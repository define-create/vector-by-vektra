/**
 * GET /api/events?tag=: an Event's Leaderboard and Matches, read through the
 * screens' data source (#73) from the database. The expected ranking is the
 * one worked out by hand in lib/services/event-data.test.ts. Every name is
 * made up.
 */

import { NextRequest } from "next/server";

jest.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/db", () => ({
  prisma: {
    user: { findUnique: jest.fn(async () => ({ openClubId: null, vectorTeamSince: null, player: { deletedAt: null, clubMemberships: [{ clubId: "founders-club" }] }, clubRoles: [] })) },
    match: { findMany: jest.fn() },
    player: { findMany: jest.fn() },
    dispute: { findMany: jest.fn() },
    givenBadge: { findMany: jest.fn(async () => []) },
  },
}));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { GET } from "./route";

const RATINGS: Record<string, number> = { Riley: 1100, Casey: 1050, Morgan: 990, Drew: 940 };
const p = (name: string, team: number) => ({ playerId: name, team, player: { displayName: name } });
const match = (id: string, d: number, t1: [string, string], t2: [string, string], games: [number, number][]) => ({
  id,
  matchDate: new Date(`2026-12-${d}T23:00:00Z`),
  participants: [p(t1[0], 1), p(t1[1], 1), p(t2[0], 2), p(t2[1], 2)],
  games: games.map(([team1Score, team2Score]) => ({ team1Score, team2Score })),
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: "user-1" } } as never);
  jest.mocked(prisma.match.findMany).mockResolvedValue([
    match("m2", 20, ["Riley", "Casey"], ["Morgan", "Drew"], [[11, 7]]),
    match("m1", 19, ["Riley", "Morgan"], ["Casey", "Drew"], [[11, 4]]),
  ] as never);
  jest.mocked(prisma.player.findMany).mockImplementation((async ({ where }: { where: { id: { in: string[] } } }) =>
    where.id.in.map((id) => ({ id, displayName: id, rating: RATINGS[id] }))) as never);
  jest.mocked(prisma.dispute.findMany).mockResolvedValue([] as never);
});

it("ranks the Event's Players by wins, then head-to-head, with their current Rating", async () => {
  const res = await GET(new NextRequest("http://localhost/api/events?tag=Tuesday%20Ladder"));
  const { leaderboard, matches } = await res.json();

  expect(leaderboard.map((r: Record<string, unknown>) => [r.displayName, r.wins, r.losses, r.rank, r.rating])).toEqual([
    ["Riley", 2, 0, 1, 1100],
    ["Morgan", 1, 1, 2, 990],
    ["Casey", 1, 1, 3, 1050],
    ["Drew", 0, 2, 4, 940],
  ]);
  expect(matches.map((m: { id: string }) => m.id)).toEqual(["m2", "m1"]);
});

it("reads only the Event's Matches that aren't Void, newest first", async () => {
  await GET(new NextRequest("http://localhost/api/events?tag=Tuesday%20Ladder"));
  expect(jest.mocked(prisma.match.findMany).mock.calls[0]![0]).toMatchObject({
    where: { tag: "Tuesday Ladder", voidedAt: null },
    orderBy: { matchDate: "desc" },
  });
});

it("shows only the open Club's Matches when two Clubs use the same Event name (#79)", async () => {
  const inClub = {
    "founders-club": [match("m2", 20, ["Riley", "Casey"], ["Morgan", "Drew"], [[11, 7]])],
    "club-harbour": [match("h1", 21, ["Riley", "Drew"], ["Casey", "Morgan"], [[11, 9]])],
  };
  jest.mocked(prisma.match.findMany).mockImplementation((async ({ where }: { where: { clubId: keyof typeof inClub } }) =>
    inClub[where.clubId] ?? []) as never);
  // Riley is a Member of both Clubs, with Harbour open.
  jest.mocked(prisma.user.findUnique).mockResolvedValue({
    openClubId: "club-harbour",
    vectorTeamSince: null,
    player: { deletedAt: null, clubMemberships: [{ clubId: "founders-club" }, { clubId: "club-harbour" }] },
    clubRoles: [],
  } as never);

  const { leaderboard, matches } = await (await GET(new NextRequest("http://localhost/api/events?tag=Tuesday%20Ladder"))).json();

  expect(matches.map((m: { id: string }) => m.id)).toEqual(["h1"]);
  expect(leaderboard.map((r: { displayName: string; wins: number }) => [r.displayName, r.wins])).toEqual([
    ["Riley", 1],
    ["Drew", 1],
    ["Casey", 0],
    ["Morgan", 0],
  ]);
});
