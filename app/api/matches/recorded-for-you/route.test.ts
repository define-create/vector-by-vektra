/**
 * @jest-environment node
 *
 * POST /api/matches/recorded-for-you — opening "Recorded for you" (#46).
 * The database is a small in-memory one that applies the query's own filter.
 */

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/db", () => ({
  prisma: { user: { findUnique: jest.fn(), update: jest.fn() }, match: { findMany: jest.fn() } },
}));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { getRecordedForYou, type RecordedForYou } from "@/lib/services/recorded-for-you";
import { POST } from "./route";

const ME_USER = "user-me";
const OTHER_USER = "user-other";
const NOW = "2026-12-18T20:00:00.000Z"; // 3 pm on Friday, Dec 18 in New York

interface Row {
  id: string;
  enteredByUserId: string;
  createdAt: Date;
  voidedAt: Date | null;
  participants: { playerId: string; team: number; player: { displayName: string } }[];
  [key: string]: unknown;
}

const seat = (playerId: string, displayName: string, team: number) => ({ playerId, team, player: { displayName } });

function row(id: string, createdAt: string, over: Partial<Row> = {}): Row {
  return {
    id,
    matchDate: new Date(createdAt),
    createdAt: new Date(createdAt),
    tag: null,
    voidedAt: null,
    enteredByUserId: OTHER_USER,
    enteredBy: { displayName: "Gray" },
    participants: [seat("p1", "Avery", 1), seat("p2", "Blake", 1), seat("p3", "Casey", 2), seat("p4", "Drew", 2)],
    games: [{ gameOrder: 1, team1Score: 11, team2Score: 9 }],
    disputes: [],
    ...over,
  };
}

interface Where {
  participants: { some: { playerId: string } };
  enteredByUserId: { not: string };
  createdAt: { gte: Date };
  voidedAt: null;
}

function setUp(rows: Row[], account: { seenAt?: string; player?: { id: string; deletedAt: Date | null } | null } = {}) {
  const user = {
    recordedForYouSeenAt: account.seenAt ? new Date(account.seenAt) : null,
    player: account.player === undefined ? { id: "p1", deletedAt: null } : account.player,
  };
  (prisma.user.findUnique as jest.Mock).mockImplementation(async () => ({ ...user }));
  (prisma.user.update as jest.Mock).mockImplementation(async ({ data }) => Object.assign(user, data));
  (prisma.match.findMany as jest.Mock).mockImplementation(async ({ where }: { where: Where }) =>
    rows
      .filter(
        (r) =>
          r.participants.some((p) => p.playerId === where.participants.some.playerId) &&
          r.enteredByUserId !== where.enteredByUserId.not &&
          r.createdAt >= where.createdAt.gte &&
          r.voidedAt === where.voidedAt,
      )
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
  );
}

async function open(): Promise<RecordedForYou> {
  const res = await POST();
  expect(res.status).toBe(200);
  return res.json();
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: new Date(NOW), doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
  (getServerSession as jest.Mock).mockResolvedValue({ user: { id: ME_USER } });
});
afterEach(() => jest.useRealTimers());

it("lists only my Player's non-Void Matches recorded by others, newest first", async () => {
  setUp([
    row("older", "2026-12-16T18:00:00Z"),
    row("newer", "2026-12-18T18:00:00Z"),
    row("mine", "2026-12-18T18:10:00Z", { enteredByUserId: ME_USER }),
    row("void", "2026-12-18T18:20:00Z", { voidedAt: new Date(NOW) }),
    row("not-in-it", "2026-12-18T18:30:00Z", {
      participants: [seat("p5", "Emery", 1), seat("p2", "Blake", 1), seat("p3", "Casey", 2), seat("p4", "Drew", 2)],
    }),
  ]);

  expect((await open()).matches.map((m) => m.id)).toEqual(["newer", "older"]);
});

it("keeps a Match for 7 days, to the end of the Club Day", async () => {
  // Dec 11 in New York runs from 05:00 UTC.
  setUp([row("in", "2026-12-11T05:00:00Z"), row("out", "2026-12-11T04:59:59Z")]);

  expect((await open()).matches.map((m) => m.id)).toEqual(["in"]);
});

it("lists a Correction by when it was recorded, even of an older Match", async () => {
  setUp([row("correction", "2026-12-18T18:00:00Z", { matchDate: new Date("2026-11-20T12:00:00Z"), replacesMatchId: "x" })]);

  expect((await open()).matches).toMatchObject([
    { id: "correction", matchDate: "2026-11-20T12:00:00.000Z", recordedAt: "2026-12-18T18:00:00.000Z" },
  ]);
});

it("says which Matches are disputed, and which can be", async () => {
  setUp([
    row("open", "2026-12-18T18:03:00Z"),
    row("disputed", "2026-12-18T18:02:00Z", { disputes: [{ status: "open" }] }),
    row("expired", "2026-12-18T18:01:30Z", { disputes: [{ status: "expired" }] }),
    row("old-correction", "2026-12-18T18:01:00Z", { matchDate: new Date("2026-12-10T12:00:00Z") }),
  ]);

  expect((await open()).matches).toMatchObject([
    { id: "open", disputed: false, canDispute: true },
    { id: "disputed", disputed: true, canDispute: false },
    { id: "expired", disputed: false, canDispute: false },
    { id: "old-correction", disputed: false, canDispute: false },
  ]);
});

it("tells each Match from my side", async () => {
  setUp([
    row("m", "2026-12-18T18:00:00Z", {
      tag: "Tuesday Ladder",
      participants: [seat("p4", "Drew", 1), seat("p3", "Casey", 1), seat("p1", "Avery", 2), seat("p2", "Blake", 2)],
      games: [
        { gameOrder: 2, team1Score: 11, team2Score: 4 },
        { gameOrder: 1, team1Score: 9, team2Score: 11 },
        { gameOrder: 3, team1Score: 11, team2Score: 8 },
      ],
    }),
  ]);

  expect((await open()).matches).toEqual([
    {
      id: "m",
      matchDate: "2026-12-18T18:00:00.000Z",
      recordedAt: "2026-12-18T18:00:00.000Z",
      recordedBy: "Gray",
      event: "Tuesday Ladder",
      outcome: "loss",
      partner: "Blake",
      opponents: ["Casey", "Drew"],
      score: "11–9, 4–11, 8–11",
      disputed: false,
      canDispute: true,
    },
  ]);
});

it("counts everything as unseen until the list is first opened", async () => {
  setUp([row("a", "2026-12-17T18:00:00Z"), row("b", "2026-12-18T18:00:00Z")]);

  expect((await getRecordedForYou(ME_USER)).unseen).toBe(2);
});

it("counts only Matches recorded after the last opening", async () => {
  setUp([row("a", "2026-12-17T18:00:00Z"), row("b", "2026-12-18T18:00:00Z")], { seenAt: "2026-12-18T00:00:00Z" });

  expect((await getRecordedForYou(ME_USER)).unseen).toBe(1);
});

it("marks the list as seen when it's opened, and not before", async () => {
  setUp([row("a", "2026-12-18T18:00:00Z")]);

  await getRecordedForYou(ME_USER);
  expect(prisma.user.update).not.toHaveBeenCalled();

  expect((await open()).unseen).toBe(1);
  expect(prisma.user.update).toHaveBeenCalledWith({
    where: { id: ME_USER },
    data: { recordedForYouSeenAt: new Date(NOW) },
  });
  expect(await getRecordedForYou(ME_USER)).toMatchObject({ matches: [{ id: "a" }], unseen: 0 });
});

it.each([
  ["no Player", null],
  ["a deleted Player", { id: "p1", deletedAt: new Date(NOW) }],
])("is empty for an Account with %s", async (_, player) => {
  setUp([row("a", "2026-12-18T18:00:00Z")], { player });

  expect(await open()).toEqual({ matches: [], unseen: 0 });
});

it("needs a signed-in Account", async () => {
  (getServerSession as jest.Mock).mockResolvedValue(null);

  expect((await POST()).status).toBe(401);
  expect(prisma.user.update).not.toHaveBeenCalled();
});

it("leaves the badge alone when the list can't be read", async () => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  setUp([]);
  (prisma.match.findMany as jest.Mock).mockRejectedValue(new Error("down"));

  expect((await POST()).status).toBe(500);
  expect(prisma.user.update).not.toHaveBeenCalled();
});
