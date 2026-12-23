// The database-backed ScreenSource (#73). Each query is the one its screen
// used before, moved here unchanged.

import { prisma } from "@/lib/db";
import { disputedMatchIds } from "@/lib/services/disputes";
import { EDITABLE_MATCH_INCLUDE } from "@/lib/services/editable-matches";
import type { CommandFilter } from "@/lib/services/command";
import type { PlayerSearch, ScreenSource } from "./source";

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
const searchWhere = ({ query, unclaimedOnly }: PlayerSearch) => ({
  displayName: { contains: query, mode: "insensitive" as const },
  deletedAt: null,
  ...(unclaimedOnly ? { userId: null } : {}),
});

export const databaseSource: ScreenSource = {
  clubName: async (clubId) =>
    (await prisma.club.findUnique({ where: { id: clubId }, select: { name: true } }))?.name ?? null,

  taggedMatches: (playerId) =>
    prisma.match.findMany({
      where: {
        voidedAt: null,
        tag: { not: null },
        ...(playerId ? { participants: { some: { playerId } } } : {}),
      },
      select: { tag: true, matchDate: true },
      orderBy: [{ matchDate: "desc" }, { tag: "asc" }],
    }),

  eventMatches: (tag) =>
    prisma.match.findMany({
      where: { tag, voidedAt: null },
      include: NAMED_MATCH_INCLUDE,
      orderBy: { matchDate: "desc" },
    }),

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
      where: { enteredByUserId: userId, tag: { not: null }, voidedAt: null },
      select: { tag: true, matchDate: true },
      orderBy: { matchDate: "desc" },
    }),

  searchPlayers: (search) =>
    prisma.player.findMany({
      where: searchWhere(search),
      select: {
        id: true,
        displayName: true,
        rating: true,
        claimed: true,
        optOutPredictions: true,
        _count: { select: { matchParticipants: true } },
      },
      orderBy: { displayName: "asc" },
      take: 10,
    }),

  searchPlayersWithStats: (search) =>
    prisma.player.findMany({
      where: searchWhere(search),
      select: {
        id: true,
        displayName: true,
        rating: true,
        claimed: true,
        optOutPredictions: true,
        winPct: true,
        _count: { select: { matchParticipants: true } },
        matchParticipants: {
          select: { match: { select: { matchDate: true } } },
          orderBy: { match: { matchDate: "desc" } },
          take: 1,
        },
      },
      orderBy: { displayName: "asc" },
      take: 10,
    }),

  playedWithAccount: async (userId, playerIds) => {
    const account = await prisma.user.findUnique({
      where: { id: userId },
      select: { player: { select: { id: true } } },
    });
    const myPlayerId = account?.player?.id ?? null;
    if (!myPlayerId || playerIds.length === 0) return new Set();

    const myMatches = await prisma.matchParticipant.findMany({
      where: { playerId: myPlayerId, match: { voidedAt: null } },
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
          ? { playerId, match: { voidedAt: null } }
          : { playerId, match: { voidedAt: null, matchDate: { gte: window.since } } },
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
        match: { voidedAt: null, ...dateRange(filter), ...(filter?.tag ? { tag: filter.tag } : {}) },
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
      where: { playerId, ...dateRange(filter), ...(filter?.tag ? { match: { tag: filter.tag } } : {}) },
      orderBy: { matchDate: "desc" },
      take: 20,
    }),

  matchesRecordedSince: (userId, since) =>
    prisma.match.findMany({
      where: { enteredByUserId: userId, createdAt: { gte: since }, voidedAt: null },
      include: EDITABLE_MATCH_INCLUDE,
      orderBy: { createdAt: "desc" },
    }),

  recentMatchesWithRatings: (playerId) =>
    prisma.matchParticipant.findMany({
      where: { playerId, match: { voidedAt: null } },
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

  communityStats: () => prisma.communityStats.findUnique({ where: { id: 1 } }),

  players: (ids) => prisma.player.findMany({ where: { id: { in: ids }, deletedAt: null } }),

  projectionSnapshots: (playerId) =>
    prisma.ratingSnapshot.findMany({
      where: { playerId },
      select: { matchId: true, matchDate: true, rating: true, effectiveK: true, expectedScore: true, runId: true, playerId: true },
      orderBy: { matchDate: "asc" },
    }),

  recentMatchesWithPlayers: (playerId) =>
    prisma.matchParticipant.findMany({
      where: { playerId, match: { voidedAt: null } },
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
      where: { voidedAt: null, participants: { some: { playerId } } },
      include: {
        participants: { select: { playerId: true, team: true } },
        games: { orderBy: { gameOrder: "asc" } },
      },
      orderBy: { matchDate: "desc" },
    }),

  disputedMatchIds: (userId) => disputedMatchIds(userId),
};
