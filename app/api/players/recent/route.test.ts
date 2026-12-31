/**
 * GET /api/players/recent (#40): who is told they can record for Others, and
 * whose recent Players they get, from the open Club's Matches only. Every
 * name is made up.
 */

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/db", () => ({ prisma: { user: { findUnique: jest.fn() }, match: { findMany: jest.fn() } } }));
jest.mock("@/lib/services/preview-mode", () => ({ getNewPlayerState: jest.fn() }));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { getNewPlayerState } from "@/lib/services/preview-mode";
import { clubRoleTable } from "@/lib/testing/club-role-table";
import { GET } from "./route";

const matchWith = (...names: string[]) => ({
  participants: names.map((displayName, i) => ({
    id: `mp${i}`,
    team: i < 2 ? 1 : 2,
    player: { id: `p-${displayName}`, displayName, rating: 1000, claimed: true, _count: { matchParticipants: 3 } },
  })),
});
const PLAYED = { participants: { some: { playerId: "p-Sam" } } };
const RECORDED = { enteredByUserId: "user-me" };

/** Sam's recent Players, as an Admin or Scorekeeper of the Club (#77) or neither. */
async function recentFor(role: "user" | "admin", account: { scorekeeper?: boolean; player?: boolean }) {
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: "user-me", role } } as never);
  Object.assign(prisma, {
    clubRole: clubRoleTable([
      ...(role === "admin" ? [{ userId: "user-me", role: "admin" as const }] : []),
      ...(account.scorekeeper ? [{ userId: "user-me", role: "scorekeeper" as const }] : []),
    ]),
  });
  jest.mocked(prisma.user.findUnique).mockResolvedValue({
    player: account.player === false ? null : { id: "p-Sam", deletedAt: null },
    // In the Founders Club, which is open (#83).
    clubRoles: [{ clubId: "founders-club" }],
  } as never);
  const body = await (await GET()).json();
  const names = (list?: { displayName: string }[]) => list?.map((p) => p.displayName);
  return { can: body.canRecordForOthers, players: names(body.players), others: names(body.othersPlayers) };
}

beforeEach(() => {
  jest.mocked(getNewPlayerState).mockResolvedValue({ isNew: false } as never);
  jest.mocked(prisma.match.findMany).mockReset().mockImplementation((async ({ where }: { where: { OR?: object[] } }) =>
    where.OR ? [matchWith("Avery", "Quinn", "Drew", "Taylor")] : [matchWith("Sam", "Jordan", "Riley", "Casey")]) as never);
});

it("gives a Player only their own recent Players", async () => {
  expect(await recentFor("user", {})).toEqual({ can: false, players: ["Jordan", "Riley", "Casey"], others: undefined });
});

it.each([
  ["an Admin", "admin", false],
  ["a Scorekeeper", "user", true],
] as const)("gives %s those they recorded too", async (_who, role, scorekeeper) => {
  expect(await recentFor(role, { scorekeeper })).toEqual({
    can: true,
    players: ["Jordan", "Riley", "Casey"],
    others: ["Avery", "Quinn", "Drew", "Taylor"],
  });
  expect(jest.mocked(prisma.match.findMany).mock.calls[1]![0]!.where!.OR).toEqual([PLAYED, RECORDED]);
});

it("takes them only from the open Club's Matches, so a Match recorded with them is in the Club", async () => {
  await recentFor("admin", {});

  const clubs = jest.mocked(prisma.match.findMany).mock.calls.map(([args]) => args!.where!.clubId);
  expect(clubs).toEqual(["founders-club", "founders-club"]);
});

it("works for a Scorekeeper with no Player of their own", async () => {
  expect(await recentFor("user", { scorekeeper: true, player: false })).toEqual({
    can: true,
    players: [],
    others: ["Avery", "Quinn", "Drew", "Taylor"],
  });
  expect(jest.mocked(prisma.match.findMany).mock.calls[0]![0]!.where!.OR).toEqual([RECORDED]);
});

it.each([
  ["a New Player", true],
  ["anyone else", false],
] as const)("says whether it's %s, for the layout Enter Match starts on (#151)", async (_who, isNew) => {
  jest.mocked(getNewPlayerState).mockResolvedValue({ isNew } as never);
  for (const role of ["user", "admin"] as const) {
    await recentFor(role, {});
    const body = await (await GET()).json();
    expect(body.newPlayer).toBe(isNew);
  }
  expect(getNewPlayerState).toHaveBeenCalledWith("user-me");
});
