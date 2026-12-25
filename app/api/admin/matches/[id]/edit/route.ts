import { type NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { playersInClub, signedInAdmin } from "@/lib/admin-access";
import { prisma } from "@/lib/db";
import { writeAuditEvent } from "@/lib/services/audit";
import { ensureEvent, TagTaken, tagTakenReply } from "@/lib/services/event-record";
import { settleWithMatch } from "@/lib/services/settle-dispute";
import { runRecompute } from "@/lib/services/recompute";
import { computeMatchFingerprint } from "@/lib/services/matchFingerprint";
import { closedClubReply } from "@/lib/services/closed-club-reply";

// ---------------------------------------------------------------------------
// POST /api/admin/matches/[id]/edit
// Admin: atomically void the original match and create a replacement.
// ---------------------------------------------------------------------------

interface EditMatchBody {
  team1: [string, string];
  team2: [string, string];
  games: { gameOrder: number; team1Score: number; team2Score: number }[];
  tag?: string | null;
  matchDate: string; // ISO date string e.g. "2026-04-11"
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const admin = await signedInAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (admin.closed) return closedClubReply();
  const adminId = admin.userId;

  const { id } = await params;

  // Fetch original match
  const original = await prisma.match.findUnique({
    where: { id },
    select: { id: true, voidedAt: true, matchDate: true, tag: true, clubId: true },
  });
  // Not found, too, when it's in another Club than the open one (#79).
  if (!original || original.clubId !== admin.clubId) {
    return NextResponse.json({ error: "Match not found" }, { status: 404 });
  }
  if (original.voidedAt) {
    return NextResponse.json({ error: "Match is already voided" }, { status: 409 });
  }

  // Parse + validate body
  let body: EditMatchBody;
  try {
    body = (await req.json()) as EditMatchBody;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const { team1, team2, games, tag, matchDate } = body;

  if (
    !Array.isArray(team1) || team1.length !== 2 ||
    !Array.isArray(team2) || team2.length !== 2 ||
    !Array.isArray(games) || games.length === 0 ||
    !matchDate
  ) {
    return NextResponse.json({ error: "Missing or invalid fields" }, { status: 400 });
  }

  const allPlayerIds = [...team1, ...team2];
  if (new Set(allPlayerIds).size !== 4) {
    return NextResponse.json({ error: "All four player slots must be unique" }, { status: 400 });
  }
  if (!(await playersInClub(allPlayerIds, admin.clubId))) {
    return NextResponse.json({ error: "Every Player must be in this Club." }, { status: 400 });
  }

  // Parse matchDate — treat as local noon to avoid UTC day boundary shifts
  const newMatchDate = new Date(`${matchDate}T12:00:00.000Z`);
  if (isNaN(newMatchDate.getTime())) {
    return NextResponse.json({ error: "Invalid matchDate" }, { status: 400 });
  }

  // Compute fingerprint for the new match (fingerprint check is skipped for admin edits)
  const club = await prisma.club.findUnique({ where: { id: admin.clubId }, select: { timeZone: true } });
  const fingerprint = computeMatchFingerprint(team1, team2, newMatchDate, games, club?.timeZone);

  // Atomic transaction: void original + create replacement
  let newMatch: { id: string; tag: string | null };
  try {
    newMatch = await prisma.$transaction(async (tx) => {
      // 1. Void the original
      await tx.match.update({
        where: { id },
        data: { voidedAt: new Date() },
      });

      // 2. Create the replacement match
      const created = await tx.match.create({
        data: {
          enteredByUserId: adminId,
          clubId: admin.clubId,
          matchDate: newMatchDate,
          tag: tag?.trim() ? await ensureEvent(tx, tag, adminId, admin.clubId) : null,
          fingerprint,
          replacesMatchId: id,
          participants: {
            create: [
              { playerId: team1[0], team: 1 },
              { playerId: team1[1], team: 1 },
              { playerId: team2[0], team: 2 },
              { playerId: team2[1], team: 2 },
            ],
          },
          games: {
            create: games.map((g) => ({
              gameOrder: g.gameOrder,
              team1Score: g.team1Score,
              team2Score: g.team2Score,
            })),
          },
        },
        select: { id: true, tag: true },
      });

      // 3. This also settles a Dispute about the original
      await settleWithMatch(tx, id, adminId, created.id, admin.clubId);

      return created;
    });
  } catch (err) {
    if (err instanceof TagTaken) return tagTakenReply(err);
    console.error(`[POST /api/admin/matches/${id}/edit] Transaction failed:`, err);
    return NextResponse.json({ error: "Failed to save edit — no changes were made" }, { status: 500 });
  }

  // Audit event (outside transaction — immutable, best-effort)
  await writeAuditEvent(
    {
      entityType: "Match",
      entityId: id,
      actionType: "edit_match",
      adminUserId: adminId,
      clubId: admin.clubId,
      metadata: { replacementMatchId: newMatch.id, matchDate, tag: newMatch.tag },
    },
    prisma,
  ).catch((err) => {
    console.error(`[POST /api/admin/matches/${id}/edit] Audit write failed:`, err);
  });

  // Recompute from the earlier of original and new match dates
  const fromDate = original.matchDate < newMatchDate ? original.matchDate : newMatchDate;
  let ratingsDeferred = false;
  try {
    const result = await runRecompute("admin", `auto: match edit (replaced ${id})`, fromDate);
    ratingsDeferred = result.ratingsDeferred ?? false;
  } catch (err) {
    console.error(`[POST /api/admin/matches/${id}/edit] Recompute failed:`, err);
    // Recompute failure does NOT roll back the edit — data is consistent, ratings will drift
    // until the next nightly recompute or manual admin recompute.
  }

  revalidateTag("command-data", "default");
  if (original.tag || tag) {
    revalidateTag("event", "default");
  }

  return NextResponse.json({ ok: true, newMatchId: newMatch.id, ratingsDeferred });
}
