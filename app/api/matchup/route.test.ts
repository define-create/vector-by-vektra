/**
 * GET /api/matchup: a Projection for two pairs (#73 moved its reads onto the
 * screens' data source). The expected answer was recorded from the route
 * before the move, so the move can't change it. Every name is made up.
 */

import { NextRequest } from "next/server";

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/db", () => ({
  prisma: {
    user: { findUnique: jest.fn(async () => ({ openClubId: null, vectorTeamSince: null, player: { deletedAt: null, clubMemberships: [{ clubId: "founders-club" }] }, clubRoles: [] })) },
    player: { findMany: jest.fn() },
    ratingSnapshot: { findMany: jest.fn() },
    match: { findMany: jest.fn() },
    dispute: { findMany: jest.fn() },
  },
}));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { GET } from "./route";

const player = (id: string, displayName: string, rating: number, more: object = {}) => ({
  id,
  displayName,
  rating,
  ratingConfidence: 0.6,
  ratingVolatility: 0.1,
  optOutPredictions: false,
  deletedAt: null,
  ...more,
});
const PLAYERS = [player("p1", "Riley", 1100), player("p2", "Casey", 1040), player("p3", "Morgan", 1010), player("p4", "Drew", 980)];

const m = (id: string, day: number, t1: string[], t2: string[], games: [number, number][]) => ({
  id,
  matchDate: new Date(`2026-12-${String(day).padStart(2, "0")}T23:00:00Z`),
  voidedAt: null,
  participants: [...t1.map((playerId) => ({ playerId, team: 1 })), ...t2.map((playerId) => ({ playerId, team: 2 }))],
  games: games.map(([team1Score, team2Score]) => ({ team1Score, team2Score })),
});
const MATCHES = [
  m("m4", 4, ["p3", "p4"], ["p1", "p2"], [[11, 8]]),
  m("m3", 3, ["p1", "p2"], ["p3", "p4"], [[11, 6]]),
  m("m2", 2, ["p1", "p3"], ["p2", "p4"], [[11, 9]]),
  m("m1", 1, ["p1", "p2"], ["p4", "p3"], [[11, 7]]),
];
const snap = (matchId: string, day: number, rating: number, expectedScore: number) => ({
  matchId,
  matchDate: new Date(`2026-12-${String(day).padStart(2, "0")}T23:00:00Z`),
  rating,
  effectiveK: 24,
  expectedScore,
  runId: "run-1",
  playerId: "p1",
});
const SNAPSHOTS = [snap("m1", 1, 1060, 0.55), snap("m2", 2, 1075, 0.6), snap("m3", 3, 1090, 0.58), snap("m4", 4, 1100, 0.57)];

const ask = (query: string) => GET(new NextRequest(`http://localhost/api/matchup?${query}`));
const ALL = "player1=p1&player2=p2&player3=p3&player4=p4";

beforeEach(() => {
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: "user-1" } } as never);
  jest.mocked(prisma.player.findMany).mockResolvedValue(PLAYERS as never);
  jest.mocked(prisma.ratingSnapshot.findMany).mockResolvedValue(SNAPSHOTS as never);
  jest.mocked(prisma.match.findMany).mockResolvedValue(MATCHES as never);
  jest.mocked(prisma.dispute.findMany).mockResolvedValue([{ matchId: "m3" }] as never);
});

it("projects the pairs and lists their meetings, as before", async () => {
  const res = await ask(ALL);
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual(RECORDED);
});

it("refuses when a Player isn't found", async () => {
  jest.mocked(prisma.player.findMany).mockResolvedValue(PLAYERS.slice(0, 3) as never);
  const res = await ask(ALL);
  expect(res.status).toBe(404);
  expect((await res.json()).error).toBe("Player not found: p4");
});

it("refuses when a Player opted out of Projections", async () => {
  jest.mocked(prisma.player.findMany).mockResolvedValue([...PLAYERS.slice(0, 3), player("p4", "Drew", 980, { optOutPredictions: true })] as never);
  const res = await ask(ALL);
  expect(res.status).toBe(403);
  expect((await res.json()).error).toBe("Drew has opted out of matchup projections");
});

it("needs all four Players and a session", async () => {
  expect((await ask("player1=p1&player2=p2&player3=p3")).status).toBe(400);
  jest.mocked(getServerSession).mockResolvedValue(null);
  expect((await ask(ALL)).status).toBe(401);
});

// Recorded from the route before #73.
const RECORDED = {
  "probability": 0.6062878237854281,
  "moneyline": -155,
  "ratingDiff": 75,
  "confidence": 0.6,
  "minConfidence": 0.6,
  "volatility": "±7%",
  "momentum": 13,
  "expectationGap": 3.8,
  "expectationGapLowSample": false,
  "history": [
    {
      "date": "2026-12-04",
      "result": "L",
      "score": "8–11",
      "delta": -13.7,
      "matchId": "m4",
      "disputed": false
    },
    {
      "date": "2026-12-03",
      "result": "W",
      "score": "11–6",
      "delta": 10.1,
      "matchId": "m3",
      "disputed": true
    },
    {
      "date": "2026-12-01",
      "result": "W",
      "score": "11–7",
      "delta": 10.8,
      "matchId": "m1",
      "disputed": false
    }
  ],
  "record": "2–1",
  "avgMargin": 2.4,
  "players": {
    "player1": {
      "id": "p1",
      "displayName": "Riley"
    },
    "player2": {
      "id": "p2",
      "displayName": "Casey"
    },
    "player3": {
      "id": "p3",
      "displayName": "Morgan"
    },
    "player4": {
      "id": "p4",
      "displayName": "Drew"
    }
  }
};
