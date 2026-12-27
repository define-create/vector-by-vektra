import { type NextRequest, NextResponse } from "next/server";
import { playersInClub, signedInAdmin } from "@/lib/admin-access";
import { prisma } from "@/lib/db";
import { writeAuditEvent } from "@/lib/services/audit";
import { mergePlayers } from "@/lib/services/merge-players";
import { forbiddenReply } from "@/lib/replies";

// ---------------------------------------------------------------------------
// POST /api/admin/players/merge
// Admin: merge two Players. All of mergeId's history moves to keepId,
// through the Merge service, which refuses two Players in the same Match.
// ---------------------------------------------------------------------------

export async function POST(req: NextRequest) {
  const admin = await signedInAdmin();
  if (!admin) {
    return forbiddenReply();
  }
  const adminId = admin.userId;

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

  // Both in the open Club (#79); Players in different Clubs are for the Vector Team (#82).
  if (!(await playersInClub([keepId, mergeId], admin.clubId))) {
    return NextResponse.json({ error: "Player not found" }, { status: 404 });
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
      adminUserId: adminId,
      clubId: admin.clubId,
      metadata: { keepId, mergeId, mergeDisplayName: result.mergedName },
    },
    prisma,
  );

  return NextResponse.json({ ok: true, keepId, mergeId });
}
