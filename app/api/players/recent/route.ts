import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { mayRecordForOthers, openClubIdOf } from "@/lib/services/open-club";
import type { Prisma } from "@/app/generated/prisma/client";
import { orderRecentPlayers, type RecentMatch } from "@/lib/recent-players";
import { getNewPlayerState } from "@/lib/services/preview-mode";

// ---------------------------------------------------------------------------
// GET /api/players/recent
// Recent Players for the names on Enter Match, most recent first (up to 10,
// ordered by lib/recent-players.ts), from the open Club's Matches only: a
// Match is recorded there, and only its Members can be in it.
//   players             — from Matches you played in
//   canRecordForOthers  — whether you are an Admin or a Scorekeeper
//   othersPlayers       — if so: from Matches you played in or recorded, for
//                         Recording for Others
//   newPlayer           — whether you are a New Player: with no layout picked
//                         on the phone, Enter Match starts on Court (#151)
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
  const [clubId, { isNew: newPlayer }] = await Promise.all([openClubIdOf(prisma, userId), getNewPlayerState(userId)]);

  const playedIn: Prisma.MatchWhereInput | null = myPlayerId
    ? { participants: { some: { playerId: myPlayerId } } }
    : null;
  const players = playedIn ? orderRecentPlayers(await recentMatches({ clubId, ...playedIn }), myPlayerId) : [];
  if (!(await mayRecordForOthers(prisma, userId, clubId))) {
    return NextResponse.json({ players, canRecordForOthers: false, newPlayer });
  }

  const recordedOrPlayed = { clubId, OR: [...(playedIn ? [playedIn] : []), { enteredByUserId: userId }] };
  const othersPlayers = orderRecentPlayers(await recentMatches(recordedOrPlayed), myPlayerId);
  return NextResponse.json({ players, canRecordForOthers: true, othersPlayers, newPlayer });
}
