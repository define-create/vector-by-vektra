import { type NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { FOUNDERS_CLUB_ID } from "@/lib/clubs";
import { isAdminOf } from "@/lib/services/club-roles";
import { prisma } from "@/lib/db";
import { writeAuditEvent } from "@/lib/services/audit";
import { mergePlayers } from "@/lib/services/merge-players";

// ---------------------------------------------------------------------------
// POST /api/admin/players/merge
// Admin: merge two Players. All of mergeId's history moves to keepId,
// through the Merge service, which refuses two Players in the same Match.
// Protected by middleware (admin only).
// ---------------------------------------------------------------------------

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !(await isAdminOf(prisma, session.user.id, FOUNDERS_CLUB_ID))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: { keepId?: string; mergeId?: string };
  try {
    body = (await req.json()) as { keepId?: string; mergeId?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { keepId, mergeId } = body;
  if (!keepId || !mergeId) {
    return NextResponse.json(
      { error: "keepId and mergeId are required" },
      { status: 400 },
    );
  }
  if (keepId === mergeId) {
    return NextResponse.json(
      { error: "keepId and mergeId must be different players" },
      { status: 400 },
    );
  }

  const result = await mergePlayers(keepId, mergeId);
  if (!result.ok) {
    const status = { same_player: 400, not_found: 404, already_merged: 409, shared_match: 409 }[result.reason];
    return NextResponse.json({ error: result.message }, { status });
  }

  await writeAuditEvent(
    {
      entityType: "Player",
      entityId: keepId,
      actionType: "merge_player",
      adminUserId: session.user.id,
      metadata: { keepId, mergeId, mergeDisplayName: result.mergedName },
    },
    prisma,
  );

  return NextResponse.json({ ok: true, keepId, mergeId });
}
