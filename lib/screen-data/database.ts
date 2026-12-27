// The database-backed ScreenSource (#73), for one Club (#79): every read of
// Matches is limited to that Club, so a screen shows only the open Club's
// Matches, Events and stats. A Player's Rating and its history stay the one
// Rating across all their Clubs (ADR 0004). Name search is limited to the
// Club's Members in #80.

import { prisma } from "@/lib/db";
import { openClubIdOf } from "@/lib/services/open-club";
import { disputedMatchIds } from "@/lib/services/disputes";
import { badgesShownIn } from "@/lib/services/honours";
import { EDITABLE_MATCH_INCLUDE } from "@/lib/services/editable-matches";
import type { CommandFilter } from "@/lib/services/command";
import type { PlayerSearch, PlayerSearchRow, ScreenSource } from "./source";
import { currentMemberOf } from "@/lib/clubs";

// Home's filter: a date range on the Match, and an Event.
const dateRange = (filter?: CommandFilter) =>
  filter?.from || filter?.to
    ? {
        matchDate: {
          ...(filter.from ? { gte: filter.from } : {}),
          ...(filter.to ? { lte: filter.to } : {}),
        },
      }
    : {};

// A Match with its Players' names and its Games, in order.
const NAMED_MATCH_INCLUDE = {
  participants: { include: { player: { select: { displayName: true } } } },
  games: { orderBy: { gameOrder: "asc" } },
} as const;

// The Player picker: names containing the query, ignoring case.
/** The Club's current Members who haven't been removed: its stats and its search. */
const membersOf = (clubId: string) => ({ deletedAt: null, ...currentMemberOf(clubId) });

const searchWhere = (clubId: string, { query, unclaimedOnly }: PlayerSearch) => ({
  displayName: { contains: query, mode: "insensitive" as const },
  ...membersOf(clubId),
  ...(unclaimedOnly ? { userId: null } : {}),
});

const WAITING = { where: { decidedAt: null }, select: { id: true }, take: 1 } as const;

/** Up to 10 of the Club's Members whose name contains the query. */
const findMembers = (clubId: string, search: PlayerSearch) =>
  prisma.player.findMany({
    where: searchWhere(clubId, search),
    select: {
      id: true,
      displayName: true,
      rating: true,
      claimed: true,
      optOutPredictions: true,
      winPct: true,
      _count: { select: { matchParticipants: true } },
      matchParticipants: {
        where: { match: { clubId, voidedAt: null } },
        select: { match: { select: { matchDate: true, tag: true } } },
        orderBy: { match: { matchDate: "desc" } },
        take: 1,
      },
      mergeRequestsKeeping: WAITING,
      mergeRequestsMerging: WAITING,
    },
    orderBy: { displayName: "asc" },
    take: 10,
  });

const searchRow = (p: Awaited<ReturnType<typeof findMembers>>[number]): PlayerSearchRow => {
  const last = p.matchParticipants[0]?.match;
  return {
    id: p.id,
    displayName: p.displayName,
    rating: p.rating,
    claimed: p.claimed,
    optOutPredictions: p.optOutPredictions,
    _count: p._count,
    lastPlayed: last ? { at: last.matchDate, event: last.tag } : null,
    waitingMerge: p.mergeRequestsKeeping.length + p.mergeRequestsMerging.length > 0,
  };
};


/** The screens' reads in the Account's open Club (#79). */
export async function openClubSource(userId: string): Promise<ScreenSource> {
  return databaseSourceFor(await openClubIdOf(prisma, userId));
}

/** The screens' reads in one Club: every Match read is limited to it (#79). */
export function databaseSourceFor(clubId: string): ScreenSource {
  return {
    clubName: async (clubId) =>
      (await prisma.club.findUnique({ where: { id: clubId }, select: { name: true } }))?.name ?? null,

    taggedMatches: (playerId) =>
      prisma.match.findMany({
        where: {
          clubId,
          voidedAt: null,
          tag: { not: null },
          ...(playerId ? { participants: { some: { playerId } } } : {}),
        },
        select: { tag: true, matchDate: true },
        orderBy: [{ matchDate: "desc" }, { tag: "asc" }],
      }),

    eventMatches: (tag) =>
      prisma.match.findMany({
        where: { clubId, tag, voidedAt: null },
        include: NAMED_MATCH_INCLUDE,
        orderBy: { matchDate: "desc" },
      }),

    badgesShown: (playerIds) => badgesShownIn(prisma, clubId, playerIds),
    playerRatings: (ids) =>
      prisma.player.findMany({
        where: { id: { in: ids } },
        select: { id: true, displayName: true, rating: true },
      }),

    recentClubMatches: (clubId, take) =>
      prisma.match.findMany({
        where: { clubId, voidedAt: null },
        include: NAMED_MATCH_INCLUDE,
        orderBy: { matchDate: "desc" },
        take,
      }),

    latestClubEvent: async (clubId) => {
      const m = await prisma.match.findFirst({
        where: { clubId, voidedAt: null, tag: { not: null } },
        orderBy: { matchDate: "desc" },
        select: { tag: true, matchDate: true },
      });
      return m?.tag ? { tag: m.tag, matchDate: m.matchDate } : null;
    },

    taggedMatchesRecordedBy: (userId) =>
      prisma.match.findMany({
        where: { clubId, enteredByUserId: userId, tag: { not: null }, voidedAt: null },
        select: { tag: true, matchDate: true },
        orderBy: { matchDate: "desc" },
      }),

    // Only the Club's Members (#80), with what tells same-name Players apart.
    searchPlayers: async (search) => (await findMembers(clubId, search)).map(searchRow),

    searchPlayersWithStats: async (search) =>
      (await findMembers(clubId, search)).map((p) => ({
        ...searchRow(p),
        winPct: p.winPct,
        matchParticipants: p.matchParticipants.map(({ match }) => ({ match: { matchDate: match.matchDate } })),
      })),

    playedWithAccount: async (userId, playerIds) => {
      const account = await prisma.user.findUnique({
        where: { id: userId },
        select: { player: { select: { id: true } } },
      });
      const myPlayerId = account?.player?.id ?? null;
      if (!myPlayerId || playerIds.length === 0) return new Set();

      const myMatches = await prisma.matchParticipant.findMany({
        where: { playerId: myPlayerId, match: { clubId, voidedAt: null } },
        select: { matchId: true },
      });
      const matchIds = new Set(myMatches.map((m) => m.matchId));
      if (matchIds.size === 0) return new Set();

      const shared = await prisma.matchParticipant.findMany({
        where: { playerId: { in: playerIds }, matchId: { in: Array.from(matchIds) } },
        select: { playerId: true },
      });
      return new Set(shared.map((p) => p.playerId));
    },

    playerOfAccount: (userId) => prisma.player.findFirst({ where: { userId, deletedAt: null } }),

    trajectoryMatches: (playerId, window) =>
      prisma.matchParticipant.findMany({
        where:
          "lastMatches" in window
            ? { playerId, match: { clubId, voidedAt: null } }
            : { playerId, match: { clubId, voidedAt: null, matchDate: { gte: window.since } } },
        include: { match: { include: { games: { orderBy: { gameOrder: "asc" } } } } },
        orderBy: [{ match: { matchDate: "desc" } }, { match: { createdAt: "desc" } }],
        ...("lastMatches" in window ? { take: window.lastMatches } : {}),
      }),

    ratingsAfter: (playerId, matchIds) =>
      matchIds.length
        ? prisma.ratingSnapshot.findMany({
            where: { playerId, matchId: { in: matchIds } },
            orderBy: { matchDate: "asc" },
          })
        : Promise.resolve([]),

    accountSummary: (userId) =>
      prisma.user.findUnique({ where: { id: userId }, select: { emailVerifiedAt: true, displayName: true } }),

    homeMatches: (playerId, filter) =>
      prisma.matchParticipant.findMany({
        where: {
          playerId,
          match: { clubId, voidedAt: null, ...dateRange(filter), ...(filter?.tag ? { tag: filter.tag } : {}) },
        },
        include: {
          match: {
            include: {
              participants: { include: { player: { select: { id: true, displayName: true } } } },
              games: true,
              ratingSnapshots: { where: { playerId }, take: 1 },
            },
          },
        },
        orderBy: [{ match: { matchDate: "desc" } }, { match: { createdAt: "desc" } }],
      }),

    homeSnapshots: (playerId, filter) =>
      prisma.ratingSnapshot.findMany({
        where: { playerId, ...dateRange(filter), match: { clubId, ...(filter?.tag ? { tag: filter.tag } : {}) } },
        orderBy: { matchDate: "desc" },
        take: 20,
      }),

    matchesRecordedSince: (userId, since) =>
      prisma.match.findMany({
        where: { clubId, enteredByUserId: userId, createdAt: { gte: since }, voidedAt: null },
        include: EDITABLE_MATCH_INCLUDE,
        orderBy: { createdAt: "desc" },
      }),

    recentMatchesWithRatings: (playerId) =>
      prisma.matchParticipant.findMany({
        where: { playerId, match: { clubId, voidedAt: null } },
        include: {
          match: {
            include: {
              participants: { select: { playerId: true, team: true, player: { select: { rating: true } } } },
            },
          },
        },
        orderBy: { match: { matchDate: "desc" } },
        take: 20,
      }),

    // Club stats (#79): the Ratings of the Club's current Members.
    communityStats: async () => {
      const stats = await prisma.player.aggregate({
        where: membersOf(clubId),
        _avg: { rating: true },
        _min: { rating: true },
        _max: { rating: true },
        _count: { _all: true },
      });
      if (stats._count._all === 0) return null;
      return {
        id: 1,
        avgRating: stats._avg.rating ?? 0,
        minRating: stats._min.rating ?? 0,
        maxRating: stats._max.rating ?? 0,
        totalCount: stats._count._all,
        updatedAt: new Date(),
      };
    },

    players: (ids) => prisma.player.findMany({ where: { id: { in: ids }, deletedAt: null } }),

    projectionSnapshots: (playerId) =>
      prisma.ratingSnapshot.findMany({
        where: { playerId },
        select: { matchId: true, matchDate: true, rating: true, effectiveK: true, expectedScore: true, runId: true, playerId: true },
        orderBy: { matchDate: "asc" },
      }),

    recentMatchesWithPlayers: (playerId) =>
      prisma.matchParticipant.findMany({
        where: { playerId, match: { clubId, voidedAt: null } },
        include: {
          match: {
            include: {
              participants: {
                include: {
                  player: {
                    select: {
                      id: true,
                      displayName: true,
                      rating: true,
                      claimed: true,
                      optOutPredictions: true,
                      _count: { select: { matchParticipants: true } },
                    },
                  },
                },
              },
            },
          },
        },
        orderBy: { match: { matchDate: "desc" } },
        take: 50,
      }),

    projectionMatches: (playerId) =>
      prisma.match.findMany({
        where: { clubId, voidedAt: null, participants: { some: { playerId } } },
        include: {
          participants: { select: { playerId: true, team: true } },
          games: { orderBy: { gameOrder: "asc" } },
        },
        orderBy: { matchDate: "desc" },
      }),

    disputedMatchIds: (userId) => disputedMatchIds(userId),
  };
}
