import { type NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canRecordForOthers } from "@/lib/services/scorekeepers";
import { isGuest } from "@/lib/guests";

// ---------------------------------------------------------------------------
// GET /api/admin/users?q=<name, handle or email>
// Admin: search users (case-insensitive, partial match).
// Returns up to 10 results with basic profile info.
// ---------------------------------------------------------------------------

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || session.user.role !== "admin") {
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
      role: true,
      scorekeeperSince: true,
      guestSince: true,
      player: { select: { id: true, deletedAt: true } },
    },
    take: 10,
  });

  const results = users.map((u) => ({
    id: u.id,
    // A Guest's address is a placeholder, never shown (#60).
    email: isGuest(u) ? null : u.email,
    isGuest: isGuest(u),
    handle: u.handle,
    displayName: u.displayName,
    emailVerified: u.emailVerifiedAt !== null,
    isAdmin: u.role === "admin",
    canRecordForOthers: canRecordForOthers(u.role, u),
    hasActivePlayer: u.player !== null && u.player.deletedAt === null,
  }));

  return NextResponse.json({ users: results });
}
