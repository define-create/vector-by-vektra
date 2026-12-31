/**
 * @jest-environment node
 *
 * Undo (#149): a Recorder takes back Matches they saved today, which makes them Void. Every name
 * is made up.
 */

jest.mock("next/cache", () => ({ revalidateTag: jest.fn() }));
jest.mock("@/lib/services/recompute", () => ({ runRecompute: jest.fn().mockResolvedValue({}) }));
jest.mock("@/lib/db", () => ({
  prisma: {
    match: { findMany: jest.fn(), updateMany: jest.fn() },
    club: { findUnique: jest.fn() },
    dispute: { findFirst: jest.fn(), updateMany: jest.fn() },
    auditEvent: { create: jest.fn() },
    $transaction: jest.fn(),
  },
}));

import { prisma } from "@/lib/db";
import { runRecompute } from "@/lib/services/recompute";
import { undoMatches } from "./undo";

const ME = "user-riley";
const NOW = new Date("2026-12-18T20:00:00Z"); // 3 pm on Dec 18 in New York

/** Riley & Jo beat Lee & Kit 11–7, recorded by Riley at 1 pm today in New York. */
function aMatch(id: string, over: object = {}) {
  const player = (playerId: string, name: string, team: number, userId: string | null = null) => ({
    playerId,
    team,
    player: { displayName: name, userId },
  });
  return {
    id,
    clubId: "club-harbour",
    enteredByUserId: ME,
    createdAt: new Date("2026-12-18T18:00:00Z"),
    matchDate: new Date("2026-12-18T18:00:00Z"),
    voidedAt: null,
    tag: "Sunday Social",
    participants: [player("p-lee", "Lee Ortiz", 2), player("p-riley", "Riley", 1, ME), player("p-kit", "Kit Moss", 2), player("p-jo", "Jo Park", 1)],
    games: [{ gameOrder: 1, team1Score: 11, team2Score: 7 }],
    ...over,
  };
}

let rows: ReturnType<typeof aMatch>[];
let closed: Set<string>;
let gone: Set<string>;

beforeEach(() => {
  jest.clearAllMocks();
  rows = [aMatch("m1")];
  closed = new Set();
  gone = new Set();
  jest.mocked(prisma.match.findMany).mockImplementation((async ({ where }: { where: { id: { in: string[] } } }) =>
    rows.filter((r) => where.id.in.includes(r.id))) as never);
  jest.mocked(prisma.club.findUnique).mockImplementation((async ({ where }: { where: { id: string } }) => ({
    closedAt: closed.has(where.id) ? new Date() : null,
  })) as never);
  jest.mocked(prisma.match.updateMany).mockImplementation((async ({ where }: { where: { id: string } }) => ({
    count: gone.has(where.id) ? 0 : 1,
  })) as never);
  jest.mocked(prisma.dispute.findFirst).mockResolvedValue(null);
  jest.mocked(prisma.dispute.updateMany).mockResolvedValue({ count: 1 } as never);
  jest.mocked(prisma.$transaction).mockImplementation((async (fn: (tx: typeof prisma) => unknown) => fn(prisma)) as never);
});

const voided = () => jest.mocked(prisma.match.updateMany).mock.calls.map(([args]) => args);
const audit = () => jest.mocked(prisma.auditEvent.create).mock.calls.map(([{ data }]) => data);

describe("undoMatches", () => {
  it("makes the Recorder's Match saved today Void, logs it as their Undo, works out Ratings again, and gives the Match back", async () => {
    const result = await undoMatches(["m1"], ME, NOW);

    expect(result).toEqual({
      ok: true,
      matches: [
        {
          id: "m1",
          team1: [
            { playerId: "p-riley", name: "Riley", you: true },
            { playerId: "p-jo", name: "Jo Park", you: false },
          ],
          team2: [
            { playerId: "p-lee", name: "Lee Ortiz", you: false },
            { playerId: "p-kit", name: "Kit Moss", you: false },
          ],
          score: { team1: 11, team2: 7 },
        },
      ],
    });
    expect(voided()).toEqual([{ where: { id: "m1", voidedAt: null }, data: { voidedAt: NOW } }]);
    expect(audit()).toEqual([
      expect.objectContaining({ entityType: "Match", entityId: "m1", actionType: "undo_match", adminUserId: ME, clubId: "club-harbour" }),
    ]);
    expect(runRecompute).toHaveBeenCalledWith("admin", "auto: undo", new Date("2026-12-18T18:00:00Z"));
  });

  it("settles an open Dispute on the Match, by the Recorder", async () => {
    jest.mocked(prisma.dispute.findFirst).mockResolvedValue({ id: "d1" } as never);
    await undoMatches(["m1"], ME, NOW);

    expect(jest.mocked(prisma.dispute.updateMany).mock.calls[0]![0]).toMatchObject({
      where: { id: "d1", status: "open" },
      data: { status: "adjusted", settledByUserId: ME, correctionMatchId: null },
    });
    expect(audit().map((a) => a.actionType)).toEqual(["settle_dispute", "undo_match"]);
  });

  it("gives no score for a Match of several games, which the entry screen can't hold", async () => {
    rows = [aMatch("m1", { games: [{ gameOrder: 2, team1Score: 9, team2Score: 11 }, { gameOrder: 1, team1Score: 11, team2Score: 4 }] })];
    const result = await undoMatches(["m1"], ME, NOW);
    expect(result.ok && result.matches[0]!.score).toBeNull();
  });

  const refusedWith = async (status: number, error: string, ids = ["m1"], now = NOW) => {
    const result = await undoMatches(ids, ME, now);
    expect(result).toMatchObject({ ok: false, refusal: { status, body: { error } } });
    expect(prisma.match.updateMany).not.toHaveBeenCalled();
    expect(prisma.auditEvent.create).not.toHaveBeenCalled();
    expect(runRecompute).not.toHaveBeenCalled();
  };

  it("refuses someone else's Match", async () => {
    rows = [aMatch("m1", { enteredByUserId: "user-lee" })];
    await refusedWith(403, "not_yours");
  });

  it("refuses from midnight, club time, on the day the Match was recorded", async () => {
    await refusedWith(403, "too_late", ["m1"], new Date("2026-12-19T05:00:00Z")); // midnight in New York
  });

  it("refuses a Match that's already Void", async () => {
    rows = [aMatch("m1", { voidedAt: new Date("2026-12-18T19:00:00Z") })];
    await refusedWith(409, "already_void");
  });

  it("refuses in a closed Club", async () => {
    closed.add("club-harbour");
    await refusedWith(409, "club_closed");
  });

  it("refuses a Match it can't find, and none at all", async () => {
    await refusedWith(404, "not_found", ["m1", "m-missing"]);
    await refusedWith(400, "no_matches", []);
  });

  it("makes several Matches Void at once, each logged", async () => {
    rows = [aMatch("m1"), aMatch("m2", { matchDate: new Date("2026-12-18T17:00:00Z") })];
    const result = await undoMatches(["m1", "m2"], ME, NOW);

    expect(result.ok && result.matches.map((m) => m.id)).toEqual(["m1", "m2"]);
    expect(voided().map((v) => v.where!.id)).toEqual(["m1", "m2"]);
    expect(audit().map((a) => [a.entityId, a.actionType])).toEqual([
      ["m1", "undo_match"],
      ["m2", "undo_match"],
    ]);
    expect(runRecompute).toHaveBeenCalledTimes(1);
    expect(runRecompute).toHaveBeenCalledWith("admin", "auto: undo", new Date("2026-12-18T17:00:00Z"));
  });

  it("makes none Void when any one of several can't be", async () => {
    rows = [aMatch("m1"), aMatch("m2", { enteredByUserId: "user-lee" })];
    await refusedWith(403, "not_yours", ["m1", "m2"]);
  });

  it("refuses them all when one is made Void by someone else meanwhile, so the transaction keeps none", async () => {
    rows = [aMatch("m1"), aMatch("m2")];
    gone.add("m2");
    const result = await undoMatches(["m1", "m2"], ME, NOW);
    expect(result).toMatchObject({ ok: false, refusal: { status: 409, body: { error: "already_void" } } });
    expect(runRecompute).not.toHaveBeenCalled();
  });
});
