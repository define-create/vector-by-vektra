/**
 * An Event's Leaderboard and Matches (#73), built from whatever ScreenSource
 * it's given: the database for real Clubs, invented data for the demo.
 * Every name is made up.
 */

jest.mock("@/lib/db", () => ({ prisma: {} }));

import { buildEventData } from "./events";
import type { NamedMatchRow, ScreenSource } from "@/lib/screen-data/source";

const p = (playerId: string, team: number) => ({ playerId, team, player: { displayName: playerId } });

function match(id: string, day: number, t1: [string, string], t2: [string, string], games: [number, number][]): NamedMatchRow {
  return {
    id,
    matchDate: new Date(`2026-12-${String(day).padStart(2, "0")}T23:00:00Z`),
    participants: [p(t1[0], 1), p(t1[1], 1), p(t2[0], 2), p(t2[1], 2)],
    games: games.map(([team1Score, team2Score]) => ({ team1Score, team2Score })),
  };
}

function sourceWith(matches: NamedMatchRow[], ratings: Record<string, number>): ScreenSource {
  return {
    eventMatches: async () => matches,
    badgesShown: async () => new Map(),
    playerRatings: async (ids) => ids.map((id) => ({ id, displayName: id, rating: ratings[id] ?? 1000 })),
  } as Partial<ScreenSource> as ScreenSource;
}

it("ranks the Event's Players by wins, then head-to-head, with their current Rating", async () => {
  const source = sourceWith(
    [
      match("m2", 20, ["Riley", "Casey"], ["Morgan", "Drew"], [[11, 7]]),
      match("m1", 19, ["Riley", "Morgan"], ["Casey", "Drew"], [[11, 4]]),
    ],
    { Riley: 1100, Casey: 1050, Morgan: 990, Drew: 940 },
  );

  const { leaderboard } = await buildEventData(source, "Tuesday Ladder");

  expect(leaderboard.map((r) => [r.displayName, r.wins, r.losses, r.rank, r.rating])).toEqual([
    ["Riley", 2, 0, 1, 1100],
    ["Morgan", 1, 1, 2, 990], // level with Casey on wins and head-to-head; ahead on points
    ["Casey", 1, 1, 3, 1050],
    ["Drew", 0, 2, 4, 940],
  ]);
});

it("lists the Event's Matches newest first, as recorded", async () => {
  const source = sourceWith([match("m2", 20, ["Riley", "Casey"], ["Morgan", "Drew"], [[7, 11]])], {});

  const { matches } = await buildEventData(source, "Tuesday Ladder");

  expect(matches).toEqual([
    {
      id: "m2",
      matchDate: "2026-12-20T23:00:00.000Z",
      team1Names: ["Riley", "Casey"],
      team2Names: ["Morgan", "Drew"],
      team1Won: false,
      score: "7–11",
    },
  ]);
});
