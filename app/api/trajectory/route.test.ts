/**
 * GET /api/trajectory: Match Statistics for the signed-in Player, read
 * through the screens' data source (#73) from the database. The expected
 * numbers are the ones worked out by hand in lib/services/trajectory.test.ts.
 */

import { NextRequest } from "next/server";

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/db", () => ({
  prisma: {
    user: { findUnique: jest.fn(async () => ({ openClubId: null, vectorTeamSince: null, player: { deletedAt: null, clubMemberships: [{ clubId: "founders-club" }] }, clubRoles: [] })) },
    player: { findFirst: jest.fn() },
    matchParticipant: { findMany: jest.fn() },
    ratingSnapshot: { findMany: jest.fn() },
  },
}));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { GET } from "./route";

const NOW = new Date("2026-12-23T18:00:00Z");
const day = (d: number) => new Date(`2026-12-${String(d).padStart(2, "0")}T23:00:00Z`);
const played = (matchId: string, d: number, team: number, games: [number, number][]) => ({
  matchId,
  team,
  match: { id: matchId, matchDate: day(d), createdAt: day(d), games: games.map(([team1Score, team2Score]) => ({ team1Score, team2Score })) },
});

const ask = (horizon?: string) =>
  GET(new NextRequest(`http://localhost/api/trajectory${horizon ? `?horizon=${horizon}` : ""}`));

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: NOW });
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: "user-1" } } as never);
  jest.mocked(prisma.player.findFirst).mockResolvedValue({ id: "player-1" } as never);
  jest.mocked(prisma.matchParticipant.findMany).mockResolvedValue([
    played("m3", 3, 2, [[6, 11]]),
    played("m2", 2, 2, [[11, 5]]),
    played("m1", 1, 1, [[11, 7]]),
  ] as never);
  jest.mocked(prisma.ratingSnapshot.findMany).mockResolvedValue([
    { matchId: "m1", rating: 1010 },
    { matchId: "m2", rating: 995 },
  ] as never);
});
afterEach(() => jest.useRealTimers());

it("answers with the Player's Ratings over time, win rate, record and points difference", async () => {
  const res = await ask();
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({
    ratingSeries: [
      { matchDate: "2026-12-01T23:00:00.000Z", rating: 1010 },
      { matchDate: "2026-12-02T23:00:00.000Z", rating: 995 },
    ],
    winRate: 2 / 3,
    record: { wins: 2, losses: 1 },
    pointDifferential: 3,
  });
});

it("reads the Account's own Player, and only Matches that aren't Void", async () => {
  await ask("7days");
  expect(prisma.player.findFirst).toHaveBeenCalledWith({ where: { userId: "user-1", deletedAt: null } });
  expect(jest.mocked(prisma.matchParticipant.findMany).mock.calls[0]![0]).toMatchObject({
    where: { playerId: "player-1", match: { voidedAt: null, matchDate: { gte: new Date(NOW.getTime() - 7 * 86_400_000) } } },
  });
  expect(prisma.ratingSnapshot.findMany).toHaveBeenCalledWith(
    expect.objectContaining({ where: { playerId: "player-1", matchId: { in: ["m1", "m2", "m3"] } } }),
  );
});

it("takes the last 10 Matches by default", async () => {
  await ask("nonsense");
  expect(jest.mocked(prisma.matchParticipant.findMany).mock.calls[0]![0]).toMatchObject({
    where: { playerId: "player-1", match: { voidedAt: null } },
    take: 10,
  });
});

it("is for signed-in Accounts only", async () => {
  jest.mocked(getServerSession).mockResolvedValue(null);
  expect((await ask()).status).toBe(401);
});
