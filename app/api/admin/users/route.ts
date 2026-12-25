import { type NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { FOUNDERS_CLUB_ID } from "@/lib/clubs";
import { isAdminOf } from "@/lib/services/club-roles";
import { prisma } from "@/lib/db";
import { isGuest } from "@/lib/guests";

// ---------------------------------------------------------------------------
// GET /api/admin/users?q=<name, handle or email>
// Admin: search users (case-insensitive, partial match).
// Returns up to 10 results with basic profile info and their Club roles.
// ---------------------------------------------------------------------------

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !(await isAdminOf(prisma, session.user.id, FOUNDERS_CLUB_ID))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const q = req.nextUrl.searchParams.get("q");
  if (!q || !q.trim()) {
    return NextResponse.json({ error: "Query parameter 'q' is required" }, { status: 400 });
  }

  const contains = { contains: q.trim(), mode: "insensitive" as const };
  const users = await prisma.user.findMany({
    where: { OR: [{ displayName: contains }, { handle: contains }, { email: contains }] },
    orderBy: [{ displayName: "asc" }, { id: "asc" }],
    select: {
      id: true,
      email: true,
      handle: true,
      displayName: true,
      emailVerifiedAt: true,
      guestSince: true,
      player: { select: { id: true, deletedAt: true } },
    },
    take: 10,
  });

  // Their roles in the Club (#77), not the account-wide columns.
  const roles = await prisma.clubRole.findMany({
    where: { clubId: FOUNDERS_CLUB_ID, userId: { in: users.map((u) => u.id) } },
    select: { userId: true, role: true },
  });
  const holds = (userId: string, role: string) => roles.some((r) => r.userId === userId && r.role === role);

  const results = users.map((u) => ({
    id: u.id,
    // A Guest's address is a placeholder, never shown (#60).
    email: isGuest(u) ? null : u.email,
    isGuest: isGuest(u),
    handle: u.handle,
    displayName: u.displayName,
    emailVerified: u.emailVerifiedAt !== null,
    isAdmin: holds(u.id, "admin"),
    isScorekeeper: holds(u.id, "scorekeeper"),
    hasActivePlayer: u.player !== null && u.player.deletedAt === null,
  }));

  return NextResponse.json({ users: results });
}
