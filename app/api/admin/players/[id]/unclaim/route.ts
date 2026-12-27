import { type NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { playersInClub, signedInAdmin } from "@/lib/admin-access";
import { prisma } from "@/lib/db";
import { writeAuditEvent } from "@/lib/services/audit";
import { forbiddenReply } from "@/lib/replies";

// ---------------------------------------------------------------------------
// POST /api/admin/players/[id]/unclaim
// Admin: revert a claimed player profile back to unclaimed shadow state.
// ---------------------------------------------------------------------------

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const admin = await signedInAdmin();
  if (!admin) {
    return forbiddenReply();
  }
  const adminId = admin.userId;

  try {
    const { id } = await params;

    const player = await prisma.player.findUnique({ where: { id } });

    // Not found, too, when they aren't in the open Club (#79).
    if (!player || !(await playersInClub([id], admin.clubId))) {
      return NextResponse.json({ error: "Player not found" }, { status: 404 });
    }
    if (player.deletedAt) {
      return NextResponse.json({ error: "Player is already deleted" }, { status: 409 });
    }
    if (!player.claimed || player.userId === null) {
      return NextResponse.json({ error: "Player is not claimed" }, { status: 409 });
    }

    const unclaimedUserId = player.userId;

    await prisma.player.update({
      where: { id },
      data: {
        userId: null,
        claimed: false,
        claimedAt: null,
        trustTier: "unverified",
      },
    });

    await writeAuditEvent(
      {
        entityType: "Player",
        entityId: id,
        actionType: "unclaim_profile",
        adminUserId: adminId,
        clubId: admin.clubId,
        metadata: { unclaimedUserId },
      },
      prisma,
    );

    revalidateTag("command", "default");
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[POST /api/admin/players/[id]/unclaim] Error:", error);
    return NextResponse.json({ error: "Couldn't make the Player Unclaimed" }, { status: 500 });
  }
}
