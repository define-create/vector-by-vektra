// The database-backed ScreenSource (#73). Each query is the one its screen
// used before, moved here unchanged.

import { prisma } from "@/lib/db";
import { disputedMatchIds } from "@/lib/services/disputes";
import type { ScreenSource } from "./source";

export const databaseSource: ScreenSource = {
  eventMatches: (tag) =>
    prisma.match.findMany({
      where: { tag, voidedAt: null },
      include: {
        participants: { include: { player: { select: { displayName: true } } } },
        games: { orderBy: { gameOrder: "asc" } },
      },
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
      include: {
        participants: { include: { player: { select: { displayName: true } } } },
        games: { orderBy: { gameOrder: "asc" } },
      },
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

  players: (ids) => prisma.player.findMany({ where: { id: { in: ids }, deletedAt: null } }),

  projectionSnapshots: (playerId) =>
    prisma.ratingSnapshot.findMany({
      where: { playerId },
      select: { matchId: true, matchDate: true, rating: true, effectiveK: true, expectedScore: true, runId: true, playerId: true },
      orderBy: { matchDate: "asc" },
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
