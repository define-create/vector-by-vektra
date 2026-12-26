/**
 * What a new Player's Home shows of their Club (#71): the Leaderboard of its
 * latest Event and its most recent Matches, all real. It reads through a
 * ScreenSource (#73); here, an in-memory one. Every name is made up.
 */

jest.mock("@/lib/db", () => ({ prisma: {} }));

import { getClubHome } from "./club-home";
import type { NamedMatchRow, ScreenSource } from "@/lib/screen-data/source";

const p = (name: string, team: number) => ({ playerId: `${name}-id`, team, player: { displayName: name } });

function match(id: string, date: string, t1: [string, string], t2: [string, string], score: [number, number]): NamedMatchRow {
  return {
    id,
    matchDate: new Date(date),
    participants: [p(t1[0], 1), p(t1[1], 1), p(t2[0], 2), p(t2[1], 2)],
    games: [{ team1Score: score[0], team2Score: score[1] }],
  };
}

const recent = [
  match("m2", "2026-12-20T23:00:00Z", ["Riley", "Casey"], ["Morgan", "Drew"], [7, 11]),
  match("m1", "2026-12-19T23:00:00Z", ["Quinn", "Avery"], ["Jordan", "Taylor"], [11, 4]),
];

function source(more: Partial<ScreenSource> = {}): ScreenSource {
  return {
    recentClubMatches: jest.fn(async () => recent),
    latestClubEvent: jest.fn(async () => null),
    eventMatches: jest.fn(async () => recent),
    badgesShown: jest.fn(async () => new Map()),
    playerRatings: jest.fn(async (ids: string[]) => ids.map((id) => ({ id, displayName: id, rating: 1000 }))),
    ...more,
  } as Partial<ScreenSource> as ScreenSource;
}

it("lists the Club's latest Matches, winners first with their score first", async () => {
  const s = source();
  const { recentMatches } = await getClubHome("founders-club", s);

  expect(recentMatches).toEqual([
    { id: "m2", matchDate: "2026-12-20T23:00:00.000Z", winners: ["Morgan", "Drew"], losers: ["Riley", "Casey"], score: "11–7" },
    { id: "m1", matchDate: "2026-12-19T23:00:00.000Z", winners: ["Quinn", "Avery"], losers: ["Jordan", "Taylor"], score: "11–4" },
  ]);
  expect(s.recentClubMatches).toHaveBeenCalledWith("founders-club", 5);
});

it("shows the top 5 of the Leaderboard of the Club's latest Event", async () => {
  const s = source({ latestClubEvent: jest.fn(async () => ({ tag: "Tuesday Ladder", matchDate: new Date("2026-12-20T23:00:00Z") })) });

  const { latestEvent } = await getClubHome("founders-club", s);

  expect(latestEvent?.name).toBe("Tuesday Ladder");
  expect(latestEvent?.date).toBe("2026-12-20T23:00:00.000Z");
  expect(latestEvent?.leaderboard).toHaveLength(5); // 8 Players played; the top 5 are shown
  expect(s.eventMatches).toHaveBeenCalledWith("Tuesday Ladder");
});

it("has no latest Event when no Match in the Club has an Event", async () => {
  const s = source({ recentClubMatches: jest.fn(async () => []) });
  expect(await getClubHome("founders-club", s)).toEqual({ latestEvent: null, recentMatches: [] });
  expect(s.eventMatches).not.toHaveBeenCalled();
});
