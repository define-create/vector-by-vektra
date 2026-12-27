import { type NextRequest, NextResponse } from "next/server";
import { signedInAdmin } from "@/lib/admin-access";
import { prisma } from "@/lib/db";
import { isGuest } from "@/lib/guests";
import { heldRoles, type ClubRoleKind } from "@/lib/services/club-roles";
import { forbiddenReply } from "@/lib/replies";

// ---------------------------------------------------------------------------
// GET /api/admin/users?q=<name, handle or email>
// Admin: search the open Club's Accounts (case-insensitive, partial match),
// or any Account by its whole email.
// Returns up to 10 results with basic profile info and their Club roles.
// ---------------------------------------------------------------------------

export async function GET(req: NextRequest) {
  const admin = await signedInAdmin();
  if (!admin) {
    return forbiddenReply();
  }

  const q = req.nextUrl.searchParams.get("q");
  if (!q || !q.trim()) {
    return NextResponse.json({ error: "Query parameter 'q' is required" }, { status: 400 });
  }

  const contains = { contains: q.trim(), mode: "insensitive" as const };
  const byNameHandleOrEmail = { OR: [{ displayName: contains }, { handle: contains }, { email: contains }] };
  // The open Club's Accounts, by part of a name, handle or email; any other
  // Account only by its whole email, so other Clubs' people can't be browsed.
  // The Vector Team can find anyone (#79).
  const inClub = {
    OR: [
      { player: { clubMemberships: { some: { clubId: admin.clubId } } } },
      { clubRoles: { some: { clubId: admin.clubId } } },
    ],
  };
  const where = admin.vectorTeam
    ? byNameHandleOrEmail
    : { OR: [{ AND: [byNameHandleOrEmail, inClub] }, { email: { equals: q.trim(), mode: "insensitive" as const } }] };
  const users = await prisma.user.findMany({
    where,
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

  // Their roles in the open Club (#77, #78), not the account-wide columns.
  const roles = await heldRoles(prisma, admin.clubId, users.map((u) => u.id));
  const holds = (userId: string, role: ClubRoleKind) => roles.some((r) => r.userId === userId && r.role === role);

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
