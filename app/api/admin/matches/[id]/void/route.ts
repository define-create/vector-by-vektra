import { type NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { signedInAdmin } from "@/lib/admin-access";
import { prisma } from "@/lib/db";
import { writeAuditEvent } from "@/lib/services/audit";
import { settleWithMatch } from "@/lib/services/settle-dispute";
import { runRecompute } from "@/lib/services/recompute";
import { closedClubReply } from "@/lib/services/closed-club-reply";

// ---------------------------------------------------------------------------
// POST /api/admin/matches/[id]/void
// Admin: soft-void a match.
// ---------------------------------------------------------------------------

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const admin = await signedInAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (admin.closed) return closedClubReply();
  const adminId = admin.userId;

  const { id } = await params;

  const match = await prisma.match.findUnique({
    where: { id },
    select: { id: true, voidedAt: true, tag: true, clubId: true },
  });
  // Not found, too, when it's in another Club than the open one (#79).
  if (!match || match.clubId !== admin.clubId) {
    return NextResponse.json({ error: "Match not found" }, { status: 404 });
  }
  if (match.voidedAt) {
    return NextResponse.json({ error: "Match is already voided" }, { status: 409 });
  }

  const updated = await prisma.$transaction(async (tx) => {
    await settleWithMatch(tx, id, adminId, null, admin.clubId);
    return tx.match.update({ where: { id }, data: { voidedAt: new Date() } });
  });

  await writeAuditEvent(
    {
      entityType: "Match",
      entityId: id,
      actionType: "void_match",
      adminUserId: adminId,
      clubId: admin.clubId,
    },
    prisma,
  );

  // Trigger full recompute after void — void changes the replay from that match forward.
  // Failure must not affect the void response; errors are logged server-side.
  let ratingsDeferred = false;
  try {
    const result = await runRecompute("admin", "auto: match void");
    ratingsDeferred = result.ratingsDeferred ?? false;
  } catch (err) {
    console.error(`[POST /api/admin/matches/${id}/void] Recompute failed:`, err);
  }

  revalidateTag("command-data", "default");
  if (match.tag) {
    revalidateTag("event", "default");
  }

  return NextResponse.json({ ok: true, match: updated, ratingsDeferred });
}
