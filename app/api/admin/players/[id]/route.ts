import { type NextRequest, NextResponse } from "next/server";
import { playersInClub, signedInAdmin } from "@/lib/admin-access";
import { prisma } from "@/lib/db";
import { writeAuditEvent } from "@/lib/services/audit";
import { forbiddenReply } from "@/lib/replies";

// ---------------------------------------------------------------------------
// PATCH /api/admin/players/[id]
// Admin: edit player identity fields.
// ---------------------------------------------------------------------------

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const admin = await signedInAdmin();
  if (!admin) {
    return forbiddenReply();
  }
  const adminId = admin.userId;

  const { id } = await params;

  let body: { displayName?: string };
  try {
    body = (await req.json()) as { displayName?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { displayName } = body;
  if (!displayName || displayName.trim().length === 0) {
    return NextResponse.json(
      { error: "displayName is required" },
      { status: 400 },
    );
  }

  const player = await prisma.player.findUnique({ where: { id } });
  // Not found, too, when they aren't in the open Club (#79).
  if (!player || player.deletedAt || !(await playersInClub([id], admin.clubId))) {
    return NextResponse.json({ error: "Player not found" }, { status: 404 });
  }

  const before = { displayName: player.displayName };
  const after = { displayName: displayName.trim() };

  const updated = await prisma.player.update({
    where: { id },
    data: { displayName: after.displayName },
  });

  await writeAuditEvent(
    {
      entityType: "Player",
      entityId: id,
      actionType: "edit_player_identity",
      adminUserId: adminId,
      clubId: admin.clubId,
      metadata: { before, after },
    },
    prisma,
  );

  return NextResponse.json({ ok: true, player: updated });
}
