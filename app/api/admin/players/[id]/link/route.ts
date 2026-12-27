import { type NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { playersInClub, signedInAdmin } from "@/lib/admin-access";
import { prisma } from "@/lib/db";
import { writeAuditEvent } from "@/lib/services/audit";
import { forbiddenReply } from "@/lib/replies";

// ---------------------------------------------------------------------------
// POST /api/admin/players/[id]/link
// Admin: link an unclaimed shadow profile to an existing user account.
// ---------------------------------------------------------------------------

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const admin = await signedInAdmin();
  if (!admin) {
    return forbiddenReply();
  }
  const adminId = admin.userId;

  try {
    const { id } = await params;

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    }

    const { userId } = body as Record<string, string>;
    if (!userId) {
      return NextResponse.json({ error: "userId is required" }, { status: 400 });
    }

    const player = await prisma.player.findUnique({ where: { id } });

    // Not found, too, when they aren't in the open Club (#79).
    if (!player || player.deletedAt || !(await playersInClub([id], admin.clubId))) {
      return NextResponse.json({ error: "Player not found" }, { status: 404 });
    }
    if (player.userId !== null) {
      return NextResponse.json({ error: "Player is already claimed" }, { status: 409 });
    }

    const targetUser = await prisma.user.findUnique({
      where: { id: userId },
      include: { player: { select: { id: true, deletedAt: true } } },
    });

    if (!targetUser) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    if (targetUser.player && targetUser.player.deletedAt === null) {
      return NextResponse.json({ error: "This Account already has a Player" }, { status: 409 });
    }

    await prisma.player.update({
      where: { id },
      data: {
        userId,
        claimed: true,
        claimedAt: new Date(),
        trustTier: "verified_email",
      },
    });

    await writeAuditEvent(
      {
        entityType: "Player",
        entityId: id,
        actionType: "claim_profile",
        adminUserId: adminId,
        clubId: admin.clubId,
        metadata: { linkedByAdmin: true, linkedUserId: userId },
      },
      prisma,
    );

    revalidateTag("command", "default");
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[POST /api/admin/players/[id]/link] Error:", error);
    return NextResponse.json({ error: "Couldn't Claim the Player for this Account" }, { status: 500 });
  }
}
