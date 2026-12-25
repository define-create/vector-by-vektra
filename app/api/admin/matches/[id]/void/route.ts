import { type NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { FOUNDERS_CLUB_ID } from "@/lib/clubs";
import { isAdminOf } from "@/lib/services/club-roles";
import { prisma } from "@/lib/db";
import { writeAuditEvent } from "@/lib/services/audit";
import { settleWithMatch } from "@/lib/services/settle-dispute";
import { runRecompute } from "@/lib/services/recompute";

// ---------------------------------------------------------------------------
// POST /api/admin/matches/[id]/void
// Admin: soft-void a match. Protected by middleware (admin only).
// ---------------------------------------------------------------------------

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getServerSession(authOptions);
  // The real check: proxy.ts only reads the session's hint (#77).
  if (!session?.user?.id || !(await isAdminOf(prisma, session.user.id, FOUNDERS_CLUB_ID))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;

  const match = await prisma.match.findUnique({
    where: { id },
    select: { id: true, voidedAt: true, tag: true },
  });
  if (!match) {
    return NextResponse.json({ error: "Match not found" }, { status: 404 });
  }
  if (match.voidedAt) {
    return NextResponse.json({ error: "Match is already voided" }, { status: 409 });
  }

  const updated = await prisma.$transaction(async (tx) => {
    await settleWithMatch(tx, id, session.user.id, null);
    return tx.match.update({ where: { id }, data: { voidedAt: new Date() } });
  });

  await writeAuditEvent(
    {
      entityType: "Match",
      entityId: id,
      actionType: "void_match",
      adminUserId: session.user.id,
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
