/**
 * Match Statistics (Trajectory) for one Player (#73): Ratings over time, win
 * rate, record and points difference, built from any ScreenSource. The
 * source here is in memory.
 */

jest.mock("@/lib/db", () => ({ prisma: {} }));

import { buildTrajectory } from "./trajectory";
import type { ParticipationWithGames, ScreenSource } from "@/lib/screen-data/source";

const NOW = new Date("2026-12-23T18:00:00Z");

const played = (matchId: string, day: number, team: number, games: [number, number][]): ParticipationWithGames => ({
  matchId,
  team,
  match: {
    id: matchId,
    matchDate: new Date(`2026-12-${String(day).padStart(2, "0")}T23:00:00Z`),
    createdAt: new Date(`2026-12-${String(day).padStart(2, "0")}T23:30:00Z`),
    games: games.map(([team1Score, team2Score]) => ({ team1Score, team2Score })),
  },
});

function source(more: Partial<ScreenSource> = {}): ScreenSource {
  return {
    playerOfAccount: jest.fn(async () => ({ id: "player-1" })),
    // Newest first, as the database gives them
    trajectoryMatches: jest.fn(async () => [
      played("m3", 3, 2, [[6, 11]]), // won 11–6
      played("m2", 2, 2, [[11, 5]]), // lost 5–11
      played("m1", 1, 1, [[11, 7]]), // won 11–7
    ]),
    ratingsAfter: jest.fn(async () => [
      { matchId: "m1", rating: 1010 },
      { matchId: "m2", rating: 995 },
    ]),
    ...more,
  } as Partial<ScreenSource> as ScreenSource;
}

beforeEach(() => jest.useFakeTimers({ now: NOW }));
afterEach(() => jest.useRealTimers());

it("adds up the Player's Matches, oldest first, with their Rating after each", async () => {
  expect(await buildTrajectory(source(), "user-1", "10games")).toEqual({
    ratingSeries: [
      { matchDate: "2026-12-01T23:00:00.000Z", rating: 1010 },
      { matchDate: "2026-12-02T23:00:00.000Z", rating: 995 },
    ],
    winRate: 2 / 3,
    record: { wins: 2, losses: 1 },
    pointDifferential: 4 - 6 + 5,
  });
});

it("asks for the last 10 Matches, or the Matches of the last 7 or 30 days", async () => {
  const s = source();
  await buildTrajectory(s, "user-1", "10games");
  await buildTrajectory(s, "user-1", "7days");
  await buildTrajectory(s, "user-1", "30days");

  expect(jest.mocked(s.trajectoryMatches).mock.calls).toEqual([
    ["player-1", { lastMatches: 10 }],
    ["player-1", { since: new Date(NOW.getTime() - 7 * 86_400_000) }],
    ["player-1", { since: new Date(NOW.getTime() - 30 * 86_400_000) }],
  ]);
  expect(s.ratingsAfter).toHaveBeenCalledWith("player-1", ["m1", "m2", "m3"]);
});

it("is empty for an Account with no Player", async () => {
  const s = source({ playerOfAccount: jest.fn(async () => null) });
  expect(await buildTrajectory(s, "user-1", "10games")).toEqual({
    ratingSeries: [],
    winRate: null,
    record: { wins: 0, losses: 0 },
    pointDifferential: 0,
  });
  expect(s.trajectoryMatches).not.toHaveBeenCalled();
});
