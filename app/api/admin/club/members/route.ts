import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { signedInAdmin } from "@/lib/admin-access";
import { removeMember } from "@/lib/services/club-lifecycle";

// ---------------------------------------------------------------------------
// The open Club's Members (#85), for its Admins and the Vector Team.
//   GET                — { members: [{ playerId, displayName }] }, by name
//   DELETE ?playerId=  — removes a Member: their membership and roles end,
//                        their Matches stay. Not the Club's last Admin. A
//                        closed Club can still lose Members.
// ---------------------------------------------------------------------------

export const LAST_ADMIN_REMOVED = "They're this Club's only Admin. Make someone else an Admin first.";

const forbidden = () => NextResponse.json({ error: "Forbidden" }, { status: 403 });

export async function GET() {
  const admin = await signedInAdmin();
  if (!admin) return forbidden();
  const rows = await prisma.clubMember.findMany({
    where: { clubId: admin.clubId, leftAt: null },
    include: { player: { select: { displayName: true, deletedAt: true } } },
  });
  const members = rows
    .filter((r) => !r.player.deletedAt)
    .map((r) => ({ playerId: r.playerId, displayName: r.player.displayName }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName) || a.playerId.localeCompare(b.playerId));
  return NextResponse.json({ members });
}

export async function DELETE(req: NextRequest) {
  const admin = await signedInAdmin();
  if (!admin) return forbidden();
  const playerId = req.nextUrl.searchParams.get("playerId");
  if (!playerId) return NextResponse.json({ error: "playerId is required" }, { status: 400 });

  const result = await prisma.$transaction((tx) =>
    removeMember(tx, { clubId: admin.clubId, playerId, byUserId: admin.userId }, new Date()),
  );
  if (result === "not_member") return NextResponse.json({ error: "They aren't a Member of this Club." }, { status: 404 });
  if (result === "last_admin") return NextResponse.json({ error: LAST_ADMIN_REMOVED }, { status: 409 });
  return NextResponse.json({ ok: true });
}
