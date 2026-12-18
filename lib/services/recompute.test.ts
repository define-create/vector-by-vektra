/**
 * @jest-environment node
 *
 * Recalculating after a Match was made Void: a Player who is in no remaining
 * Match of the window gets their earlier Rating back (#48).
 */

jest.mock("@/lib/db", () => ({
  prisma: {
    ratingRun: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
    match: { findMany: jest.fn() },
    ratingSnapshot: { findMany: jest.fn(), deleteMany: jest.fn(), createMany: jest.fn() },
    matchParticipant: { groupBy: jest.fn(), findMany: jest.fn() },
    player: { update: jest.fn(), findMany: jest.fn() },
    communityStats: { upsert: jest.fn() },
  },
}));

import { prisma } from "@/lib/db";
import { runRecompute } from "./recompute";

const DAY = new Date("2026-12-15T23:30:00Z");
const EARLIER = new Date("2026-12-10T18:00:00Z");

const seats: [string, number][] = [["p1", 1], ["p2", 1], ["p3", 2], ["p5", 2]];

/** The Correction: p5 played instead of p4. The Void original's snapshots are still there. */
const CORRECTION = {
  id: "m2",
  matchDate: DAY,
  createdAt: DAY,
  participants: seats.map(([playerId, team]) => ({ playerId, team })),
  games: [{ team1Score: 11, team2Score: 9, gameOrder: 1 }],
};
const VOID_PLAYERS = ["p1", "p2", "p3", "p4"];

const updateOf = (id: string) =>
  jest.mocked(prisma.player.update).mock.calls.map(([args]) => args).find((args) => args.where.id === id)?.data;

let before: { playerId: string; rating: number; matchDate: Date; match: { createdAt: Date } }[];

beforeEach(() => {
  jest.clearAllMocks();
  before = [{ playerId: "p4", rating: 1042, matchDate: EARLIER, match: { createdAt: EARLIER } }];
  jest.mocked(prisma.ratingRun.findFirst).mockResolvedValue(null);
  jest.mocked(prisma.ratingRun.create).mockResolvedValue({ id: "run" } as never);
  jest.mocked(prisma.match.findMany).mockResolvedValue([CORRECTION] as never);
  // Asked by Player for earlier Ratings, otherwise for the snapshots of Void Matches.
  jest.mocked(prisma.ratingSnapshot.findMany).mockImplementation((async ({ where }: { where: { playerId?: object } }) =>
    where.playerId ? before : VOID_PLAYERS.map((playerId) => ({ playerId }))) as never);
  jest.mocked(prisma.matchParticipant.groupBy).mockResolvedValue([] as never);
  jest.mocked(prisma.matchParticipant.findMany).mockResolvedValue([]);
  jest.mocked(prisma.player.findMany).mockResolvedValue([]);
});

it("gives a Player left out of the Correction their earlier Rating back", async () => {
  await runRecompute("admin", "test", DAY);
  expect(updateOf("p4")).toEqual({ rating: 1042, winPct: null });
  expect(updateOf("p5")).toMatchObject({ rating: expect.any(Number), ratingConfidence: expect.any(Number) });
});

it("gives them the starting Rating when it was their only Match, in a full run too", async () => {
  before = [];
  await runRecompute("admin", "test", DAY);
  expect(updateOf("p4")).toEqual({ rating: 1000, winPct: null });

  jest.mocked(prisma.player.update).mockClear();
  await runRecompute("nightly");
  expect(updateOf("p4")).toMatchObject({ rating: 1000, winPct: null, ratingConfidence: 0 });
});

it("removes the Void Match's snapshots, and never starts from one", async () => {
  await runRecompute("admin", "test", DAY);
  const ofVoid = { match: { voidedAt: { not: null } }, matchDate: { gte: DAY } };
  expect(prisma.ratingSnapshot.deleteMany).toHaveBeenCalledWith({
    where: { OR: [{ matchId: { in: ["m2"] } }, ofVoid] },
  });
  const starting = jest.mocked(prisma.ratingSnapshot.findMany).mock.calls[1]![0]!.where;
  expect(starting).toMatchObject({ matchDate: { lt: DAY }, match: { voidedAt: null } });
});
