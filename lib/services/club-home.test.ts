/**
 * What a new Player's Home shows of their Club (#71): the Leaderboard of its
 * latest Event and its most recent Matches, all real. Every name is made up.
 */

jest.mock("@/lib/db", () => ({
  prisma: { match: { findMany: jest.fn(), findFirst: jest.fn() } },
}));

jest.mock("@/lib/services/events", () => ({
  ...jest.requireActual("@/lib/services/events"),
  getEventData: jest.fn(),
}));

import { prisma } from "@/lib/db";
import { getEventData } from "@/lib/services/events";
import { getClubHome } from "./club-home";

const findMany = prisma.match.findMany as jest.Mock;
const findFirst = prisma.match.findFirst as jest.Mock;

const p = (playerId: string, displayName: string, team: number) => ({ playerId, team, player: { displayName } });

function match(id: string, date: string, t1: [string, string], t2: [string, string], score: [number, number]) {
  return {
    id,
    matchDate: new Date(date),
    participants: [p(`${t1[0]}-id`, t1[0], 1), p(`${t1[1]}-id`, t1[1], 1), p(`${t2[0]}-id`, t2[0], 2), p(`${t2[1]}-id`, t2[1], 2)],
    games: [{ team1Score: score[0], team2Score: score[1] }],
  };
}

const ranked = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i}`, displayName: `Player ${i}`, rating: 1000, wins: 9 - i, losses: i, rank: i + 1, tied: false }));

beforeEach(() => {
  jest.clearAllMocks();
  findMany.mockResolvedValue([]);
  findFirst.mockResolvedValue(null);
});

it("lists the Club's latest Matches, winners first with their score first", async () => {
  findMany.mockResolvedValue([
    match("m2", "2026-12-20T23:00:00Z", ["Riley", "Casey"], ["Morgan", "Drew"], [7, 11]),
    match("m1", "2026-12-19T23:00:00Z", ["Quinn", "Avery"], ["Jordan", "Taylor"], [11, 4]),
  ]);

  const { recentMatches } = await getClubHome("founders-club");

  expect(recentMatches).toEqual([
    { id: "m2", matchDate: "2026-12-20T23:00:00.000Z", winners: ["Morgan", "Drew"], losers: ["Riley", "Casey"], score: "11–7" },
    { id: "m1", matchDate: "2026-12-19T23:00:00.000Z", winners: ["Quinn", "Avery"], losers: ["Jordan", "Taylor"], score: "11–4" },
  ]);
  expect(findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { clubId: "founders-club", voidedAt: null },
      orderBy: { matchDate: "desc" },
      take: 5,
    }),
  );
});

it("shows the top of the Leaderboard of the Club's latest Event", async () => {
  findFirst.mockResolvedValue({ tag: "Tuesday Ladder", matchDate: new Date("2026-12-20T23:00:00Z") });
  (getEventData as jest.Mock).mockResolvedValue({ leaderboard: ranked(8), matches: [] });

  const { latestEvent } = await getClubHome("founders-club");

  expect(latestEvent).toEqual({ name: "Tuesday Ladder", date: "2026-12-20T23:00:00.000Z", leaderboard: ranked(5) });
  expect(getEventData).toHaveBeenCalledWith("Tuesday Ladder");
  expect(findFirst).toHaveBeenCalledWith(
    expect.objectContaining({ where: { clubId: "founders-club", voidedAt: null, tag: { not: null } } }),
  );
});

it("has no latest Event when no Match in the Club has an Event", async () => {
  const home = await getClubHome("founders-club");
  expect(home).toEqual({ latestEvent: null, recentMatches: [] });
  expect(getEventData).not.toHaveBeenCalled();
});
