/**
 * POST /api/matches/check (#42): which Matches in the review look already
 * recorded. The rule itself is tested in ../duplicate.test.ts, which runs the
 * same code. Every name is made up.
 */

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/db", () => ({
  // Only reads: a write would throw, as there is nothing to call.
  prisma: {
    user: { findUnique: jest.fn() },
    player: { findMany: jest.fn(), findFirst: jest.fn() },
    match: { findMany: jest.fn() },
    event: { findUnique: jest.fn() },
    // The open Club (#78): none chosen, so the Founders Club, in its own time zone.
    club: { findUnique: jest.fn() },
    // Nobody in the Matches has left the open Club (#85).
    clubMember: { findFirst: jest.fn(async () => null) },
  },
}));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { clubRoleTable, type HeldRole } from "@/lib/testing/club-role-table";

// The Recorder holds no Club role (#77) unless a test gives one.
const roles: HeldRole[] = [];

let sameName: object[] = [];
beforeEach(() => {
  roles.splice(0, roles.length);
  Object.assign(prisma, { clubRole: clubRoleTable(roles) });
});
import { KNOWN_PLAYERS, ME, ME_USER, OPP1, OPP2, OTHER1, OTHER2, at, batchRequest, earlierMatch, id, myMatch } from "../test-fixtures";
import { POST } from "./route";

beforeEach(() => {
  jest.clearAllMocks();
  at("2026-03-31T12:00:00.000Z"); // 8 am Mar 31 in New York
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: ME_USER, role: "user" } } as never);
  jest.mocked(prisma.user.findUnique).mockResolvedValue({ id: ME_USER, displayName: "Avery", player: ME } as never);
  sameName = [];
  // Players asked for by id, or the Club's Unclaimed Players with a typed name (#80).
  jest.mocked(prisma.player.findMany).mockImplementation((async (args: { where: { id?: { in: string[] } } }) =>
    args.where.id ? KNOWN_PLAYERS.filter((p) => args.where.id!.in.includes(p.id)) : sameName) as never);
  jest.mocked(prisma.player.findFirst).mockResolvedValue(null);
  jest.mocked(prisma.match.findMany).mockResolvedValue([] as never);
  jest.mocked(prisma.event.findUnique).mockResolvedValue(null);
});

afterEach(() => {
  jest.useRealTimers();
});

const check = (body: unknown) => POST(batchRequest(body));
const another = () => myMatch({ score: { team1: 4, team2: 11 } });

it("names the earlier Match for each duplicate, and only those", async () => {
  jest.mocked(prisma.match.findMany).mockResolvedValue([earlierMatch({ tag: "Sat Social" })] as never);
  const res = await check({ event: "Sat Social", matches: [another(), myMatch()] });

  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({
    duplicates: [
      {
        index: 1,
        existing: {
          id: "earlier-match",
          matchDate: "2026-03-31T11:00:00.000Z",
          event: "Sat Social",
          recordedBy: "Gray",
          recordedByYou: false,
        },
      },
    ],
  });
});

it("answers with none when nothing matches", async () => {
  const res = await check({ event: null, matches: [myMatch()] });
  expect(await res.json()).toEqual({ duplicates: [] });
});

it("looks up the Event under its own spelling", async () => {
  jest.mocked(prisma.event.findUnique).mockResolvedValue({ name: "Sat Social", clubId: "founders-club" } as never);
  jest.mocked(prisma.match.findMany).mockResolvedValue([
    earlierMatch({ tag: "Sat Social", matchDate: "2026-03-27T15:00:00.000Z" }),
  ] as never);
  const res = await check({ event: "sat  social", matches: [myMatch()] });
  expect((await res.json()).duplicates).toHaveLength(1);
});

it("finds a duplicate for a confirmed name that is already an Unclaimed Player", async () => {
  sameName = [OPP2];
  jest.mocked(prisma.match.findMany).mockResolvedValue([earlierMatch()] as never);
  const res = await check({ matches: [myMatch({ team2: [id(OPP1.id), { name: "drew", confirmed: true }] })] });
  expect((await res.json()).duplicates).toHaveLength(1);
});

it("refuses what saving would: signed out, a body it can't read, someone else's Match, a tie", async () => {
  const theirs = myMatch({ team1: [id(OTHER1.id), id(OTHER2.id)] });
  expect((await check({ matches: [theirs] })).status).toBe(403);
  expect((await check({ matches: [myMatch({ score: { team1: 9, team2: 9 } })] })).status).toBe(422);
  expect((await check("{")).status).toBe(400);
  jest.mocked(getServerSession).mockResolvedValue(null);
  expect((await check({ matches: [myMatch()] })).status).toBe(401);
  expect(prisma.match.findMany).not.toHaveBeenCalled();
});

it("lets a Scorekeeper of the Club check a Match they didn't play in", async () => {
  roles.push({ userId: ME_USER, role: "scorekeeper" });
  jest.mocked(prisma.user.findUnique).mockResolvedValue({ id: ME_USER, displayName: "Avery", player: ME } as never);
  const res = await check({ matches: [myMatch({ team1: [id(OTHER1.id), id(OTHER2.id)] })] });
  expect(res.status).toBe(200);
});
