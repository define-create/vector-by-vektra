/**
 * What a new Player's Home shows of their Club (#71): the Leaderboard of its
 * latest Event and its most recent Matches, all real. It reads through a
 * ScreenSource (#73); here, an in-memory one. Every name is made up.
 */

jest.mock("@/lib/db", () => ({ prisma: {} }));

import { getClubHome, getLastEvent } from "./club-home";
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

describe("the last Event on a New Player's Home (#95)", () => {
  // Riley played twice at the Holiday Cup, the latest, and once at the Tuesday Ladder.
  const tagged = [
    { tag: "Holiday Cup", matchDate: new Date("2026-12-20T23:00:00Z") },
    { tag: "Holiday Cup", matchDate: new Date("2026-12-20T22:00:00Z") },
    { tag: "Tuesday Ladder", matchDate: new Date("2026-12-15T23:00:00Z") },
  ];

  it("is the Event of their latest Match, with how many of its Matches they played and its Leaderboard", async () => {
    const s = source({ taggedMatches: jest.fn(async () => tagged) });

    const last = await getLastEvent(s, "Riley-id");

    expect(s.taggedMatches).toHaveBeenCalledWith("Riley-id");
    expect(s.eventMatches).toHaveBeenCalledWith("Holiday Cup");
    expect(last?.name).toBe("Holiday Cup");
    expect(last?.date).toBe("2026-12-20T23:00:00.000Z");
    expect(last?.matchesPlayed).toBe(1); // of the Event's Matches, Riley played in m2

    expect(last?.leaderboard.length).toBeGreaterThan(0);
  });

  it("keeps the Player on the Leaderboard when they're below the top 5", async () => {
    // 7 Players; Riley lost all 3 Matches, everyone else won one.
    const cup = [
      match("c3", "2026-12-20T23:00:00Z", ["Eden", "Finley"], ["Avery", "Riley"], [11, 6]),
      match("c2", "2026-12-20T22:30:00Z", ["Casey", "Drew"], ["Riley", "Eden"], [11, 8]),
      match("c1", "2026-12-20T22:00:00Z", ["Avery", "Blake"], ["Riley", "Casey"], [11, 5]),
    ];
    const s = source({ taggedMatches: jest.fn(async () => tagged), eventMatches: jest.fn(async () => cup) });

    const last = await getLastEvent(s, "Riley-id");

    const names = last!.leaderboard.map((p) => p.displayName);
    expect(names).toHaveLength(6);
    expect(names[5]).toBe("Riley");
    expect(names.slice(0, 5)).not.toContain("Riley");
  });

  it("is none when the Player has played in no Event", async () => {
    const s = source({ taggedMatches: jest.fn(async () => []) });
    expect(await getLastEvent(s, "Riley-id")).toBeNull();
    expect(s.eventMatches).not.toHaveBeenCalled();
  });
});
