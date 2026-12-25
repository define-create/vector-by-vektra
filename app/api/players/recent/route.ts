import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { FOUNDERS_CLUB_ID } from "@/lib/clubs";
import { canRecordForOthers } from "@/lib/services/club-roles";
import type { Prisma } from "@/app/generated/prisma/client";
import { orderRecentPlayers, type RecentMatch } from "@/lib/recent-players";

// ---------------------------------------------------------------------------
// GET /api/players/recent
// Recent Players for the names on Enter Match, most recent first (up to 10,
// ordered by lib/recent-players.ts):
//   players             — from Matches you played in
//   canRecordForOthers  — whether you are an Admin or a Scorekeeper
//   othersPlayers       — if so: from Matches you played in or recorded, for
//                         Recording for Others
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
  const userId = session.user.id;

  const account = await prisma.user.findUnique({
    where: { id: userId },
    select: { player: { select: { id: true, deletedAt: true } } },
  });
  const myPlayerId = account?.player && !account.player.deletedAt ? account.player.id : null;

  const playedIn: Prisma.MatchWhereInput | null = myPlayerId
    ? { participants: { some: { playerId: myPlayerId } } }
    : null;
  const players = playedIn ? orderRecentPlayers(await recentMatches(playedIn), myPlayerId) : [];
  if (!(await canRecordForOthers(prisma, userId, FOUNDERS_CLUB_ID))) {
    return NextResponse.json({ players, canRecordForOthers: false });
  }

  const recordedOrPlayed = { OR: [...(playedIn ? [playedIn] : []), { enteredByUserId: userId }] };
  const othersPlayers = orderRecentPlayers(await recentMatches(recordedOrPlayed), myPlayerId);
  return NextResponse.json({ players, canRecordForOthers: true, othersPlayers });
}
