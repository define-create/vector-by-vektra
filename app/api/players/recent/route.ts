import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import type { Prisma } from "@/app/generated/prisma/client";
import { orderRecentPlayers, type RecentMatch } from "@/lib/recent-players";

// ---------------------------------------------------------------------------
// GET /api/players/recent
// Recent players for the chip strip on the Match screen, most recent first
// (up to 10, ordered by lib/recent-players.ts):
//   players       — from matches the current user played in (normal mode)
//   adminPlayers  — admins only: from matches they played in OR entered for
//                   others (admin mode, "enter on behalf of players")
// ---------------------------------------------------------------------------

/** Enough recent matches to find 10 distinct players. */
const MATCHES_SCANNED = 30;

async function recentMatches(where: Prisma.MatchWhereInput): Promise<RecentMatch[]> {
  const matches = await prisma.match.findMany({
    where: { ...where, voidedAt: null },
    select: {
      participants: {
        select: {
          id: true,
          team: true,
          player: {
            select: {
              id: true,
              displayName: true,
              rating: true,
              claimed: true,
              _count: { select: { matchParticipants: true } },
            },
          },
        },
      },
    },
    orderBy: [{ matchDate: "desc" }, { createdAt: "desc" }],
    take: MATCHES_SCANNED,
  });

  return matches.map((m) => ({
    participants: m.participants.map((p) => ({
      id: p.id,
      team: p.team,
      player: {
        id: p.player.id,
        displayName: p.player.displayName,
        rating: p.player.rating,
        claimed: p.player.claimed,
        matchCount: p.player._count.matchParticipants,
      },
    })),
  }));
}

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const isAdmin = session.user.role === "admin";

  // Find the current user's player profile
  const myPlayer = await prisma.player.findFirst({
    where: { userId: session.user.id, deletedAt: null },
  });

  if (!myPlayer) {
    return NextResponse.json(isAdmin ? { players: [], adminPlayers: [] } : { players: [] });
  }

  const playedIn: Prisma.MatchWhereInput = { participants: { some: { playerId: myPlayer.id } } };
  const players = orderRecentPlayers(await recentMatches(playedIn), myPlayer.id);
  if (!isAdmin) {
    return NextResponse.json({ players });
  }

  const adminPlayers = orderRecentPlayers(
    await recentMatches({ OR: [playedIn, { enteredByUserId: session.user.id }] }),
    myPlayer.id,
  );
  return NextResponse.json({ players, adminPlayers });
}
