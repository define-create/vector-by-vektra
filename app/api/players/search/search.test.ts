/**
 * GET /api/players/search: the Player picker on Enter and Projections. #73
 * moved its reads onto the screens' data source; these tests were written
 * against the route before the move. Every name is made up.
 */

import { NextRequest } from "next/server";

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/db", () => ({
  prisma: {
    user: { findUnique: jest.fn() },
    player: { findMany: jest.fn() },
    matchParticipant: { findMany: jest.fn() },
  },
}));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { GET } from "./route";

const search = (query: string) => GET(new NextRequest(`http://localhost/api/players/search?${query}`));

const row = (id: string, displayName: string, more: object = {}) => ({
  id,
  displayName,
  rating: 1000,
  claimed: false,
  optOutPredictions: false,
  _count: { matchParticipants: 4 },
  winPct: null,
  matchParticipants: [],
  mergeRequestsKeeping: [],
  mergeRequestsMerging: [],
  ...more,
});
const MEMBERS = { deletedAt: null, clubMemberships: { some: { clubId: "founders-club", leftAt: null } } };

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: "user-1" } } as never);
  jest.mocked(prisma.user.findUnique).mockResolvedValue({ player: { id: "me" }, clubRoles: [{ clubId: "founders-club" }] } as never);
  jest.mocked(prisma.matchParticipant.findMany).mockImplementation((async ({ where }: { where: { playerId: unknown } }) =>
    // First my Matches, then which of the results played in them
    where.playerId === "me" ? [{ matchId: "m1" }, { matchId: "m2" }] : [{ playerId: "p2" }]) as never);
});

it("finds Players by name and marks those who played with me", async () => {
  jest.mocked(prisma.player.findMany).mockResolvedValue([row("p1", "Casey"), row("p2", "Cassidy", { claimed: true })] as never);

  const res = await search("q=cas");

  expect(await res.json()).toEqual({
    players: [
      { id: "p1", displayName: "Casey", rating: 1000, claimed: false, optOutPredictions: false, matchCount: 4, lastPlayed: null, waitingMerge: false, playedWithMe: false },
      { id: "p2", displayName: "Cassidy", rating: 1000, claimed: true, optOutPredictions: false, matchCount: 4, lastPlayed: null, waitingMerge: false, playedWithMe: true },
    ],
  });
  expect(jest.mocked(prisma.player.findMany).mock.calls[0]![0]).toMatchObject({
    where: { displayName: { contains: "cas", mode: "insensitive" }, ...MEMBERS },
    orderBy: { displayName: "asc" },
    take: 10,
  });
  expect(prisma.matchParticipant.findMany).toHaveBeenLastCalledWith({
    where: { playerId: { in: ["p1", "p2"] }, matchId: { in: ["m1", "m2"] } },
    select: { playerId: true },
  });
});

it("adds the last Match date and win rate when asked", async () => {
  jest.mocked(prisma.player.findMany).mockResolvedValue([
    row("p1", "Casey", { winPct: 0.5, matchParticipants: [{ match: { matchDate: new Date("2026-12-20T23:00:00Z"), tag: null } }] }),
    row("p3", "Cass", { winPct: null, matchParticipants: [] }),
  ] as never);

  const res = await search("q=cas&includeStats=true");

  expect((await res.json()).players).toEqual([
    { id: "p1", displayName: "Casey", rating: 1000, claimed: false, optOutPredictions: false, matchCount: 4, lastPlayed: { at: "2026-12-20T23:00:00.000Z", event: null }, waitingMerge: false, lastMatchDate: "2026-12-20T23:00:00.000Z", winPct: 0.5, playedWithMe: false },
    { id: "p3", displayName: "Cass", rating: 1000, claimed: false, optOutPredictions: false, matchCount: 4, lastPlayed: null, waitingMerge: false, lastMatchDate: null, winPct: null, playedWithMe: false },
  ]);
});

it("looks only at Players nobody has claimed when asked", async () => {
  jest.mocked(prisma.player.findMany).mockResolvedValue([] as never);
  await search("q=cas&unclaimed=true");
  expect(jest.mocked(prisma.player.findMany).mock.calls[0]![0]).toMatchObject({
    where: { displayName: { contains: "cas", mode: "insensitive" }, ...MEMBERS, userId: null },
  });
});

it("marks nobody for an Account with no Player", async () => {
  jest.mocked(prisma.user.findUnique).mockResolvedValue({ player: null, clubRoles: [{ clubId: "founders-club" }] } as never);
  jest.mocked(prisma.player.findMany).mockResolvedValue([row("p2", "Cassidy")] as never);
  expect((await (await search("q=cas")).json()).players[0].playedWithMe).toBe(false);
});

it("answers an empty search with no Players, without reading anything", async () => {
  expect(await (await search("q=%20")).json()).toEqual({ players: [] });
  expect(prisma.player.findMany).not.toHaveBeenCalled();
});

it("is for signed-in Accounts only", async () => {
  jest.mocked(getServerSession).mockResolvedValue(null);
  expect((await search("q=cas")).status).toBe(401);
});

it("finds only the open Club's Members (#80)", async () => {
  jest.mocked(prisma.user.findUnique).mockResolvedValue({
    player: { id: "me" },
    openClubId: "club-harbour",
    vectorTeamSince: new Date("2026-01-01"),
  } as never);
  jest.mocked(prisma.player.findMany).mockResolvedValue([] as never);
  await search("q=cas");
  expect(jest.mocked(prisma.player.findMany).mock.calls[0]![0]).toMatchObject({
    where: { clubMemberships: { some: { clubId: "club-harbour", leftAt: null } } },
  });
});

it("says when each Player last played in the Club, and marks one in a waiting merge review (#80)", async () => {
  jest.mocked(prisma.player.findMany).mockResolvedValue([
    row("p1", "Casey", {
      matchParticipants: [{ match: { matchDate: new Date("2026-12-20T23:00:00Z"), tag: "Tuesday Ladder" } }],
    }),
    row("p4", "Casey", { mergeRequestsMerging: [{ id: "mr1" }] }),
  ] as never);

  const players = (await (await search("q=casey")).json()).players;

  expect(players.map(({ id, lastPlayed, waitingMerge }: Record<string, unknown>) => ({ id, lastPlayed, waitingMerge }))).toEqual([
    { id: "p1", lastPlayed: { at: "2026-12-20T23:00:00.000Z", event: "Tuesday Ladder" }, waitingMerge: false },
    { id: "p4", lastPlayed: null, waitingMerge: true },
  ]);
  expect(jest.mocked(prisma.player.findMany).mock.calls[0]![0]).toMatchObject({
    select: {
      matchParticipants: { where: { match: { clubId: "founders-club", voidedAt: null } }, take: 1 },
      mergeRequestsMerging: { where: { decidedAt: null } },
    },
  });
});
