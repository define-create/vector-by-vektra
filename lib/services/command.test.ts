/**
 * Home's data (getCommandData). #73 moved its reads onto the screens' data
 * source. The expected answers were recorded from the service before the
 * move, so the move can't change what Home shows. Every name is made up.
 */

jest.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
jest.mock("@/lib/db", () => ({
  prisma: {
    player: { findFirst: jest.fn() },
    user: { findUnique: jest.fn() },
    matchParticipant: { findMany: jest.fn() },
    ratingSnapshot: { findMany: jest.fn() },
    match: { findMany: jest.fn() },
    communityStats: { findUnique: jest.fn() },
  },
}));

import { prisma } from "@/lib/db";
import { getCommandData } from "./command";

const NAMES: Record<string, string> = {
  p1: "Riley",
  p2: "Casey",
  p3: "Morgan",
  p4: "Drew",
  p5: "Avery",
};
const RATINGS: Record<string, number> = {
  p1: 1100,
  p2: 1040,
  p3: 1010,
  p4: 980,
  p5: 1060,
};
const day = (d: number) =>
  new Date(`2026-12-${String(d).padStart(2, "0")}T23:00:00Z`);

// Eleven Matches for Riley (p1), newest first. Riley's team wins the odd days.
const DAYS = [11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
const RILEY_RATING = (d: number) => 1000 + d * 10 - (d % 2 === 0 ? 15 : 0);
const team1 = (d: number) => (d % 3 === 0 ? ["p1", "p5"] : ["p1", "p2"]);
const team2 = (d: number) => (d % 3 === 0 ? ["p2", "p4"] : ["p3", "p4"]);
const games = (d: number) =>
  d % 2 === 1
    ? [
        { gameOrder: 2, team1Score: 11, team2Score: 9 },
        { gameOrder: 1, team1Score: 11, team2Score: 6 },
      ]
    : [
        { gameOrder: 1, team1Score: 8, team2Score: 11 },
        { gameOrder: 2, team1Score: 11, team2Score: 5 },
        { gameOrder: 3, team1Score: 7, team2Score: 11 },
      ];

const participation = (d: number) => ({
  team: 1,
  match: {
    id: `m${d}`,
    matchDate: day(d),
    createdAt: day(d),
    tag: d > 8 ? "Winter League" : null,
    participants: [
      ...team1(d).map((id) => ({
        team: 1,
        playerId: id,
        player: { id, displayName: NAMES[id] },
      })),
      ...team2(d).map((id) => ({
        team: 2,
        playerId: id,
        player: { id, displayName: NAMES[id] },
      })),
    ],
    games: games(d),
    // Day 6 has no snapshot, to show a gap in the Ratings history.
    ratingSnapshots: d === 6 ? [] : [{ rating: RILEY_RATING(d) }],
  },
});

const snapshot = (d: number) => ({
  playerId: "p1",
  matchId: `m${d}`,
  matchDate: day(d),
  rating: RILEY_RATING(d),
  effectiveK: 24,
  expectedScore: 0.5 + (d % 4) * 0.05,
  runId: "run-1",
});

const opponentRow = (d: number) => ({
  team: 1,
  match: {
    participants: [...team1(d), ...team2(d)].map((id, i) => ({
      playerId: id,
      team: i < 2 ? 1 : 2,
      player: { rating: RATINGS[id] },
    })),
  },
});

const EDITABLE = [
  {
    id: "m11",
    createdAt: day(11),
    tag: "Winter League",
    participants: [
      { team: 1, player: { displayName: "Riley" } },
      { team: 1, player: { displayName: "Casey" } },
      { team: 2, player: { displayName: "Morgan" } },
      { team: 2, player: { displayName: "Drew" } },
    ],
    games: [{ gameOrder: 1, team1Score: 11, team2Score: 6 }],
  },
];

beforeEach(() => {
  jest.clearAllMocks();
  jest
    .mocked(prisma.player.findFirst)
    .mockResolvedValue({
      id: "p1",
      displayName: "Riley",
      rating: 1100,
    } as never);
  jest
    .mocked(prisma.user.findUnique)
    .mockResolvedValue({
      emailVerifiedAt: day(1),
      displayName: "Riley R",
    } as never);
  jest
    .mocked(prisma.matchParticipant.findMany)
    .mockImplementation(((args: { take?: number }) =>
      Promise.resolve(
        args.take === 20 ? DAYS.map(opponentRow) : DAYS.map(participation),
      )) as never);
  jest
    .mocked(prisma.ratingSnapshot.findMany)
    .mockResolvedValue(DAYS.map(snapshot) as never);
  jest.mocked(prisma.match.findMany).mockResolvedValue(EDITABLE as never);
  jest
    .mocked(prisma.communityStats.findUnique)
    .mockResolvedValue({
      totalCount: 12,
      avgRating: 1020,
      minRating: 900,
      maxRating: 1150,
    } as never);
});

it("shows an Account with no Player as such", async () => {
  jest.mocked(prisma.player.findFirst).mockResolvedValue(null);
  const data = await getCommandData("user-1");
  expect(data).toMatchObject({
    hasPlayer: false,
    emailVerified: true,
    userDisplayName: "Riley R",
    myPlayerId: null,
    recentMatchHistory: [],
  });
});

it("builds Home for a Player, as before", async () => {
  const data = await getCommandData("user-1");
  expect(JSON.parse(JSON.stringify(data))).toEqual(RECORDED);
});

it("hides the community stats with fewer than three Players", async () => {
  jest
    .mocked(prisma.communityStats.findUnique)
    .mockResolvedValue({
      totalCount: 2,
      avgRating: 1,
      minRating: 1,
      maxRating: 1,
    } as never);
  expect((await getCommandData("user-1")).communityStats).toBeNull();
});

it("reads a filtered window the same way as before", async () => {
  const filter = { from: day(5), to: day(10), tag: "Winter League" };
  await getCommandData("user-2", filter);
  const [participations] = jest
    .mocked(prisma.matchParticipant.findMany)
    .mock.calls.find(([a]) => !(a as { take?: number }).take)!;
  expect((participations as { where: unknown }).where).toEqual({
    playerId: "p1",
    match: {
      voidedAt: null,
      matchDate: { gte: day(5), lte: day(10) },
      tag: "Winter League",
    },
  });
  expect(
    jest.mocked(prisma.ratingSnapshot.findMany).mock.calls.at(-1)![0],
  ).toEqual({
    where: {
      playerId: "p1",
      matchDate: { gte: day(5), lte: day(10) },
      match: { tag: "Winter League" },
    },
    orderBy: { matchDate: "desc" },
    take: 20,
  });
  expect(
    (
      jest.mocked(prisma.match.findMany).mock.calls.at(-1)![0] as {
        where: { enteredByUserId: string };
      }
    ).where.enteredByUserId,
  ).toBe("user-2");
});

// Recorded from getCommandData before the move.
const RECORDED = {
  hasPlayer: true,
  emailVerified: true,
  userDisplayName: "Riley R",
  myPlayerId: "p1",
  myPlayerDisplayName: "Riley",
  rating: 1100,
  winPct: 0.5454545454545454,
  compoundingIndex: 19.438446969696972,
  driftScore: -12.727272727272723,
  recentMatchHistory: [
    {
      id: "m11",
      matchDate: "2026-12-11T23:00:00.000Z",
      outcome: "win",
      partnerName: "Casey",
      partnerId: "p2",
      opponentNames: ["Morgan", "Drew"],
      opponentIds: ["p3", "p4"],
      score: "11–6, 11–9",
      tag: "Winter League",
      ratingDelta: 25,
    },
    {
      id: "m10",
      matchDate: "2026-12-10T23:00:00.000Z",
      outcome: "loss",
      partnerName: "Casey",
      partnerId: "p2",
      opponentNames: ["Morgan", "Drew"],
      opponentIds: ["p3", "p4"],
      score: "8–11, 11–5, 7–11",
      tag: "Winter League",
      ratingDelta: -5,
    },
    {
      id: "m9",
      matchDate: "2026-12-09T23:00:00.000Z",
      outcome: "win",
      partnerName: "Avery",
      partnerId: "p5",
      opponentNames: ["Casey", "Drew"],
      opponentIds: ["p2", "p4"],
      score: "11–6, 11–9",
      tag: "Winter League",
      ratingDelta: 25,
    },
    {
      id: "m8",
      matchDate: "2026-12-08T23:00:00.000Z",
      outcome: "loss",
      partnerName: "Casey",
      partnerId: "p2",
      opponentNames: ["Morgan", "Drew"],
      opponentIds: ["p3", "p4"],
      score: "8–11, 11–5, 7–11",
      tag: null,
      ratingDelta: -5,
    },
    {
      id: "m7",
      matchDate: "2026-12-07T23:00:00.000Z",
      outcome: "win",
      partnerName: "Casey",
      partnerId: "p2",
      opponentNames: ["Morgan", "Drew"],
      opponentIds: ["p3", "p4"],
      score: "11–6, 11–9",
      tag: null,
      ratingDelta: 20,
    },
    {
      id: "m6",
      matchDate: "2026-12-06T23:00:00.000Z",
      outcome: "loss",
      partnerName: "Avery",
      partnerId: "p5",
      opponentNames: ["Casey", "Drew"],
      opponentIds: ["p2", "p4"],
      score: "8–11, 11–5, 7–11",
      tag: null,
      ratingDelta: null,
    },
    {
      id: "m5",
      matchDate: "2026-12-05T23:00:00.000Z",
      outcome: "win",
      partnerName: "Casey",
      partnerId: "p2",
      opponentNames: ["Morgan", "Drew"],
      opponentIds: ["p3", "p4"],
      score: "11–6, 11–9",
      tag: null,
      ratingDelta: 25,
    },
    {
      id: "m4",
      matchDate: "2026-12-04T23:00:00.000Z",
      outcome: "loss",
      partnerName: "Casey",
      partnerId: "p2",
      opponentNames: ["Morgan", "Drew"],
      opponentIds: ["p3", "p4"],
      score: "8–11, 11–5, 7–11",
      tag: null,
      ratingDelta: -5,
    },
    {
      id: "m3",
      matchDate: "2026-12-03T23:00:00.000Z",
      outcome: "win",
      partnerName: "Avery",
      partnerId: "p5",
      opponentNames: ["Casey", "Drew"],
      opponentIds: ["p2", "p4"],
      score: "11–6, 11–9",
      tag: null,
      ratingDelta: 25,
    },
    {
      id: "m2",
      matchDate: "2026-12-02T23:00:00.000Z",
      outcome: "loss",
      partnerName: "Casey",
      partnerId: "p2",
      opponentNames: ["Morgan", "Drew"],
      opponentIds: ["p3", "p4"],
      score: "8–11, 11–5, 7–11",
      tag: null,
      ratingDelta: -5,
    },
    {
      id: "m1",
      matchDate: "2026-12-01T23:00:00.000Z",
      outcome: "win",
      partnerName: "Casey",
      partnerId: "p2",
      opponentNames: ["Morgan", "Drew"],
      opponentIds: ["p3", "p4"],
      score: "11–6, 11–9",
      tag: null,
      ratingDelta: null,
    },
  ],
  editableMatches: [
    {
      id: "m11",
      recordedAt: "2026-12-11T23:00:00.000Z",
      expiresAt: "2026-12-12T05:00:00.000Z",
      team1: ["Casey", "Riley"],
      team2: ["Drew", "Morgan"],
      score: "11–6",
      event: "Winter League",
    },
  ],
  upcomingProbability: 0.6661394245831221,
  communityStats: {
    avg: 1020,
    min: 900,
    max: 1150,
  },
  ratingHistory: [
    {
      date: "2026-12-01T23:00:00.000Z",
      rating: 1010,
      outcome: "win",
    },
    {
      date: "2026-12-02T23:00:00.000Z",
      rating: 1005,
      outcome: "loss",
    },
    {
      date: "2026-12-03T23:00:00.000Z",
      rating: 1030,
      outcome: "win",
    },
    {
      date: "2026-12-04T23:00:00.000Z",
      rating: 1025,
      outcome: "loss",
    },
    {
      date: "2026-12-05T23:00:00.000Z",
      rating: 1050,
      outcome: "win",
    },
    {
      date: "2026-12-07T23:00:00.000Z",
      rating: 1070,
      outcome: "win",
    },
    {
      date: "2026-12-08T23:00:00.000Z",
      rating: 1065,
      outcome: "loss",
    },
    {
      date: "2026-12-09T23:00:00.000Z",
      rating: 1090,
      outcome: "win",
    },
    {
      date: "2026-12-10T23:00:00.000Z",
      rating: 1085,
      outcome: "loss",
    },
    {
      date: "2026-12-11T23:00:00.000Z",
      rating: 1110,
      outcome: "win",
    },
  ],
  driverHistory: {
    winRateHistory: [0.6, 0.4, 0.6, 0.4, 0.6, 0.4],
    ciHistory: [17.5],
    driftHistory: [-17.499999999999996],
  },
  driverDeltas: {
    winRateDelta: -0.19999999999999996,
    ciDelta: null,
    driftDelta: null,
  },
  dominantDriver: "winRate",
};
