/**
 * @jest-environment node
 *
 * POST /api/admin/disputes/[id]/settle — an Admin settles a Dispute (#48).
 */

jest.mock("next/server", () => ({ ...jest.requireActual("next/server"), after: jest.fn() }));
jest.mock("next/cache", () => ({ revalidateTag: jest.fn() }));
jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/services/recompute", () => ({ runRecompute: jest.fn() }));
jest.mock("@/lib/db", () => ({
  prisma: {
    player: { findMany: jest.fn(), findFirst: jest.fn(), create: jest.fn() },
    match: { findUniqueOrThrow: jest.fn(), findMany: jest.fn(), create: jest.fn(), updateMany: jest.fn() },
    dispute: { findUnique: jest.fn(), updateMany: jest.fn() },
    event: { findUnique: jest.fn() },
    rosterEntry: { createMany: jest.fn() },
    auditEvent: { create: jest.fn() },
    $transaction: jest.fn(),
  },
}));

import { NextRequest, after } from "next/server";
import { revalidateTag } from "next/cache";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { FOUNDERS_MEMBER, clubRoleTable, openClubTable, withAccountReads } from "@/lib/testing/club-role-table";
import { disputeBar } from "@/lib/dispute";
import { computeMatchFingerprint } from "@/lib/services/matchFingerprint";
import { runRecompute } from "@/lib/services/recompute";
import {
  ME,
  OPP1,
  OPP2,
  OTHER1,
  OTHER2,
  OUTSIDER,
  PARTNER,
  at,
  membersById,
  type PlayerLookup,
  earlierMatch,
  id,
} from "@/app/api/matches/test-fixtures";
import { POST } from "./route";

const NOW = "2026-12-18T20:00:00.000Z";
const PLAYED = new Date("2026-12-15T23:30:00.000Z"); // three days earlier
const ADMIN = "user-admin";

const seat = (team: number, playerId: string | null, newName: string | null = null) => ({ team, playerId, newName });
const FOUR = [seat(1, ME.id), seat(1, PARTNER.id), seat(2, OPP1.id), seat(2, OPP2.id)];

/** Avery & Blake beat Casey & Drew 11–9, disputed as a 9–11 loss. */
function openDispute(over: object = {}, match: object = {}) {
  return {
    id: "d1",
    matchId: "m1",
    status: "open",
    team1Score: 9,
    team2Score: 11,
    players: FOUR,
    match: {
      clubId: "founders-club",
      club: { timeZone: "America/New_York" },
      voidedAt: null,
      matchDate: PLAYED,
      tag: "Tuesday Ladder",
      participants: FOUR,
      games: [{ team1Score: 11, team2Score: 9 }],
      ...match,
    },
    ...over,
  };
}

const disputed = (over?: object, match?: object) =>
  jest.mocked(prisma.dispute.findUnique).mockResolvedValue(openDispute(over, match) as never);

const settle = (body: unknown) =>
  POST(new NextRequest("http://localhost/api/admin/disputes/d1/settle", { method: "POST", body: JSON.stringify(body) }), {
    params: Promise.resolve({ id: "d1" }),
  });

const ADJUSTED = {
  team1: [id(ME.id), id(OTHER1.id)],
  team2: [id(OPP1.id), id(OPP2.id)],
  score: { team1: 7, team2: 11 },
};

let afterTasks: (() => unknown)[];
const runAfterTasks = async () => {
  for (const task of afterTasks) await task();
};

type Correction = {
  matchDate: Date;
  fingerprint: string | null;
  participants: { create: { playerId: string; team: number }[] };
};
const correction = () => jest.mocked(prisma.match.create).mock.calls[0]![0].data as unknown as Correction;
const settledAs = () => jest.mocked(prisma.dispute.updateMany).mock.calls[0]![0];

async function expectRefused(res: Response, status: number, error: string) {
  expect(res.status).toBe(status);
  const body = await res.json();
  expect(body.error).toBe(error);
  expect(body.message).toEqual(expect.any(String));
  expect(prisma.match.create).not.toHaveBeenCalled();
  expect(prisma.auditEvent.create).not.toHaveBeenCalled();
  expect(after).not.toHaveBeenCalled();
}


let sameName: object[] = [];
beforeEach(() => {
  jest.resetAllMocks();
  at(NOW);
  afterTasks = [];
  jest.mocked(after).mockImplementation((task) => void afterTasks.push(task as () => unknown));
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: ADMIN, role: "admin" } } as never);
  // The Admin holds the Founders Club's Admin role (#77).
  Object.assign(prisma, { clubRole: clubRoleTable([{ userId: ADMIN, role: "admin" }]), club: openClubTable(), user: withAccountReads(prisma.user) });
  jest.mocked(prisma.user.findUnique).mockResolvedValue(FOUNDERS_MEMBER as never);
  jest.mocked(runRecompute).mockResolvedValue({ ratingsDeferred: false } as never);
  disputed();
  jest.mocked(prisma.player.findFirst).mockResolvedValue(null);
  sameName = [];
  // Players asked for by id, or the Match's Club's Unclaimed Players with a name (#80).
  jest.mocked(prisma.player.findMany).mockImplementation((async (args: PlayerLookup) =>
    args.where.id ? membersById(args) : sameName) as never);
  jest.mocked(prisma.player.create).mockResolvedValue({ id: "new-0" } as never);
  jest.mocked(prisma.match.findMany).mockResolvedValue([]);
  jest.mocked(prisma.match.updateMany).mockResolvedValue({ count: 1 });
  jest.mocked(prisma.match.findUniqueOrThrow).mockResolvedValue({ tag: "Tuesday Ladder" } as never);
  jest.mocked(prisma.match.create).mockResolvedValue({ id: "m2" } as never);
  jest.mocked(prisma.dispute.updateMany).mockResolvedValue({ count: 1 });
  jest.mocked(prisma.event.findUnique).mockResolvedValue({ id: "e1", clubId: "founders-club" } as never);
  jest.mocked(prisma.$transaction).mockImplementation((async (fn: (tx: typeof prisma) => unknown) => fn(prisma)) as never);
});
afterEach(() => jest.useRealTimers());

describe("who can settle", () => {
  it.each([
    ["nobody signed in", null],
    ["a Player", { user: { id: "u", role: "user" } }],
  ])("refuses %s", async (_, session) => {
    jest.mocked(getServerSession).mockResolvedValue(session as never);
    for (const action of ["accept", "reject"]) expect((await settle({ action })).status).toBe(403);
    expect(prisma.dispute.findUnique).not.toHaveBeenCalled();
    expect(prisma.dispute.updateMany).not.toHaveBeenCalled();
  });

  it.each<[string, unknown]>([
    ["nothing", null],
    ["another action", { action: "void" }],
    ["half a result", { action: "accept", result: { team1: [id("p1")] } }],
    ["“me” as a Player", { action: "accept", result: { ...ADJUSTED, team1: [{ me: true }, id(PARTNER.id)] } }],
  ])("refuses a request with %s", async (_, body) => {
    await expectRefused(await settle(body), 400, "invalid_request");
  });
});

describe("the Match's Club (#82)", () => {
  it("treats another Club's Dispute as not found, accepting or rejecting", async () => {
    disputed({}, { clubId: "club-harbour" });
    for (const action of ["accept", "reject"]) await expectRefused(await settle({ action }), 404, "not_found");
    expect(prisma.dispute.updateMany).not.toHaveBeenCalled();
    expect(prisma.match.updateMany).not.toHaveBeenCalled();
  });

  it("records the Correction in the Match's Club, on its day in the Club's time zone", async () => {
    // The Vector Team, with Harbour open, acts as its Admin.
    jest.mocked(prisma.user.findUnique).mockResolvedValue({ openClubId: "club-harbour", vectorTeamSince: new Date(NOW) } as never);
    const played = new Date("2026-12-16T02:00:00.000Z"); // still Dec 15 in New York, Dec 16 in London
    disputed({}, { clubId: "club-harbour", club: { timeZone: "Europe/London" }, matchDate: played });
    jest.mocked(prisma.event.findUnique).mockResolvedValue({ id: "e1", clubId: "club-harbour" } as never);

    expect((await settle({ action: "accept" })).status).toBe(200);
    const games = [{ team1Score: 9, team2Score: 11 }];
    expect(correction()).toMatchObject({
      clubId: "club-harbour",
      fingerprint: computeMatchFingerprint([ME.id, PARTNER.id], [OPP1.id, OPP2.id], played, games, "Europe/London"),
    });
    expect(jest.mocked(prisma.auditEvent.create).mock.calls[0]![0].data).toMatchObject({ clubId: "club-harbour" });
  });
});

describe("accepting", () => {
  it("makes the Match Void and records the proposal as its Correction", async () => {
    const res = await settle({ action: "accept" });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, outcome: "accepted", correctionId: "m2" });
    expect(prisma.match.updateMany).toHaveBeenCalledWith({
      where: { id: "m1", voidedAt: null },
      data: { voidedAt: new Date(NOW) },
    });
    const games = [{ team1Score: 9, team2Score: 11 }];
    expect(correction()).toMatchObject({
      enteredByUserId: ADMIN,
      matchDate: PLAYED,
      tag: "Tuesday Ladder",
      replacesMatchId: "m1",
      fingerprint: computeMatchFingerprint([ME.id, PARTNER.id], [OPP1.id, OPP2.id], PLAYED, games),
      participants: {
        create: [
          { playerId: ME.id, team: 1 },
          { playerId: PARTNER.id, team: 1 },
          { playerId: OPP1.id, team: 2 },
          { playerId: OPP2.id, team: 2 },
        ],
      },
      games: { create: [{ gameOrder: 1, team1Score: 9, team2Score: 11 }] },
    });
  });

  it("marks the Dispute accepted, with its Correction, and writes an audit event", async () => {
    await settle({ action: "accept" });
    expect(settledAs()).toEqual({
      where: { id: "d1", status: "open" },
      data: { status: "accepted", settledByUserId: ADMIN, settledAt: new Date(NOW), correctionMatchId: "m2" },
    });
    expect(prisma.auditEvent.create).toHaveBeenCalledTimes(1);
    expect(jest.mocked(prisma.auditEvent.create).mock.calls[0]![0].data).toMatchObject({
      entityType: "Match",
      entityId: "m1",
      actionType: "settle_dispute",
      adminUserId: ADMIN,
      metadata: { disputeId: "d1", outcome: "accepted", correctionMatchId: "m2" },
    });
  });

  it("recalculates once, from the Match's date, after the response", async () => {
    await settle({ action: "accept" });
    expect(runRecompute).not.toHaveBeenCalled();
    expect(revalidateTag).toHaveBeenCalledWith("command-data", "default");
    expect(revalidateTag).toHaveBeenCalledWith("event", "default");

    await runAfterTasks();
    expect(runRecompute).toHaveBeenCalledTimes(1);
    expect(jest.mocked(runRecompute).mock.calls[0]![2]).toEqual(PLAYED);
    expect(revalidateTag).toHaveBeenCalledTimes(4);
  });

  it("stays settled when the recalculation fails", async () => {
    const log = jest.spyOn(console, "error").mockImplementation(() => {});
    jest.mocked(runRecompute).mockRejectedValue(new Error("down"));
    expect((await settle({ action: "accept" })).status).toBe(200);
    await expect(runAfterTasks()).resolves.toBeUndefined();
    expect(log).toHaveBeenCalled();
  });

  it("creates a proposed new Player, and puts everyone on the Event's Roster", async () => {
    disputed({ players: [...FOUR.slice(0, 3), seat(2, null, "Harper Lee")] });
    expect((await settle({ action: "accept" })).status).toBe(200);
    expect(prisma.player.create).toHaveBeenCalledTimes(1);
    expect(correction().participants.create).toContainEqual({ playerId: "new-0", team: 2 });
    const { data } = jest.mocked(prisma.rosterEntry.createMany).mock.calls[0]![0]!;
    expect(data).toContainEqual({ eventId: "e1", playerId: "new-0", addedByUserId: ADMIN, source: "recorded" });
  });

  it("uses a Player who got the proposed new name in the meantime", async () => {
    disputed({ players: [...FOUR.slice(0, 3), seat(2, null, "finn")] });
    sameName = [OTHER2];
    await settle({ action: "accept" });
    expect(prisma.player.create).not.toHaveBeenCalled();
    expect(correction().participants.create).toContainEqual({ playerId: OTHER2.id, team: 2 });
  });

  it("asks to adjust a proposal with a Player of another Club", async () => {
    disputed({ players: [...FOUR.slice(0, 3), seat(2, OUTSIDER.id)] });
    await expectRefused(await settle({ action: "accept" }), 422, "needs_adjusting");
  });

  it.each(["gone", null])("asks to adjust a proposal whose Player was deleted (%s)", async (gone) => {
    disputed({ players: [...FOUR.slice(0, 3), seat(2, gone)] });
    await expectRefused(await settle({ action: "accept" }), 422, "needs_adjusting");
  });

  it("changes nothing when the Recorder already put the Match right", async () => {
    disputed({}, { games: [{ team1Score: 9, team2Score: 11 }] });
    const res = await settle({ action: "accept" });
    expect(await res.json()).toEqual({ ok: true, outcome: "accepted", correctionId: null });
    expect(settledAs().data).toMatchObject({ status: "accepted", correctionMatchId: null });
    expect(prisma.match.updateMany).not.toHaveBeenCalled();
    expect(prisma.match.create).not.toHaveBeenCalled();
    expect(after).not.toHaveBeenCalled();
  });

  it("warns when the right result is recorded already, and takes it with keep", async () => {
    const same = earlierMatch({ matchDate: "2026-12-15T23:00:00Z", score: [9, 11] });
    jest.mocked(prisma.match.findMany).mockResolvedValue([same] as never);
    const res = await settle({ action: "accept" });
    expect((await res.clone().json()).duplicates).toMatchObject([
      { existing: { id: "earlier-match", recordedBy: "Gray" } },
    ]);
    await expectRefused(res, 409, "duplicate_match");
    expect(prisma.match.updateMany).not.toHaveBeenCalled();

    expect((await settle({ action: "accept", keep: true })).status).toBe(200);
    expect(correction().fingerprint).toBeNull();
  });
});

describe("adjusting", () => {
  it("records the adjusted result instead of the proposal", async () => {
    const res = await settle({ action: "accept", result: ADJUSTED });
    expect(await res.json()).toEqual({ ok: true, outcome: "adjusted", correctionId: "m2" });
    expect(correction()).toMatchObject({
      matchDate: PLAYED,
      tag: "Tuesday Ladder",
      enteredByUserId: ADMIN,
      replacesMatchId: "m1",
      games: { create: [{ gameOrder: 1, team1Score: 7, team2Score: 11 }] },
    });
    expect(correction().participants.create.map((p) => p.playerId)).toEqual([ME.id, OTHER1.id, OPP1.id, OPP2.id]);
    expect(settledAs().data).toMatchObject({ status: "adjusted", correctionMatchId: "m2" });
  });

  it("counts as accepted when nothing was changed, also with the Teams turned around", async () => {
    const turned = {
      team1: [id(OPP2.id), id(OPP1.id)],
      team2: [id(ME.id), id(PARTNER.id)],
      score: { team1: 11, team2: 9 },
    };
    expect((await (await settle({ action: "accept", result: turned })).json()).outcome).toBe("accepted");
  });

  it("refuses the result as it's recorded now", async () => {
    const result = {
      team1: [id(ME.id), id(PARTNER.id)],
      team2: [id(OPP1.id), id(OPP2.id)],
      score: { team1: 11, team2: 9 },
    };
    await expectRefused(await settle({ action: "accept", result }), 422, "unchanged");
  });

  it.each([
    ["a tied score", { ...ADJUSTED, score: { team1: 9, team2: 9 } }],
    ["the same Player twice", { ...ADJUSTED, team1: [id(OPP1.id), id(ME.id)] }],
    ["a Player who doesn't exist", { ...ADJUSTED, team1: [id("gone"), id(ME.id)] }],
  ])("refuses %s", async (_, result) => {
    await expectRefused(await settle({ action: "accept", result }), 422, "invalid_matches");
  });
});

describe("rejecting", () => {
  it("settles the Dispute and changes no Match or Rating", async () => {
    const res = await settle({ action: "reject" });
    expect(await res.json()).toEqual({ ok: true, outcome: "rejected" });
    expect(settledAs()).toEqual({
      where: { id: "d1", status: "open" },
      data: { status: "rejected", settledByUserId: ADMIN, settledAt: new Date(NOW), correctionMatchId: null },
    });
    expect(jest.mocked(prisma.auditEvent.create).mock.calls[0]![0].data).toMatchObject({
      actionType: "settle_dispute",
      metadata: { disputeId: "d1", outcome: "rejected" },
    });
    expect(prisma.match.updateMany).not.toHaveBeenCalled();
    expect(prisma.match.create).not.toHaveBeenCalled();
    expect(after).not.toHaveBeenCalled();
  });
});

describe("a Dispute that can't be settled", () => {
  it("refuses one that doesn't exist", async () => {
    jest.mocked(prisma.dispute.findUnique).mockResolvedValue(null);
    await expectRefused(await settle({ action: "accept" }), 404, "not_found");
    await expectRefused(await settle({ action: "reject" }), 404, "not_found");
  });

  it("refuses one settled before", async () => {
    disputed({ status: "rejected" });
    await expectRefused(await settle({ action: "accept" }), 409, "already_settled");
  });

  it("refuses the second of two Admins at the same moment", async () => {
    jest.mocked(prisma.dispute.updateMany).mockResolvedValue({ count: 0 });
    await expectRefused(await settle({ action: "reject" }), 409, "already_settled");
    const res = await settle({ action: "accept" });
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe("already_settled");
    expect(prisma.auditEvent.create).not.toHaveBeenCalled();
    expect(after).not.toHaveBeenCalled();
  });

  it("can't bring back a Void Match", async () => {
    disputed({}, { voidedAt: new Date(NOW) });
    await expectRefused(await settle({ action: "accept" }), 409, "void");
    disputed();
    jest.mocked(prisma.match.updateMany).mockResolvedValue({ count: 0 }); // made Void just now
    await expectRefused(await settle({ action: "accept" }), 409, "void");
  });

  it("says so when the same Match is recorded at that moment", async () => {
    jest.mocked(prisma.match.create).mockRejectedValue(Object.assign(new Error("unique"), { code: "P2002" }));
    const res = await settle({ action: "accept" });
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe("duplicate_match");
    expect(after).not.toHaveBeenCalled();
  });
});

describe("a new Dispute afterwards", () => {
  const now = new Date(NOW);

  it("can be raised on the Correction, within the 7 days of the original", async () => {
    await settle({ action: "accept" });
    const { matchDate, participants } = correction();
    const corrected = { enteredByUserId: ADMIN, voidedAt: null, matchDate, participants: participants.create, disputes: [] };
    const me = { userId: "user-me", playerId: ME.id };
    expect(disputeBar(corrected, me, now)).toBeNull();
    expect(disputeBar(corrected, me, new Date("2026-12-23T12:00:00Z"))).toBe("too_late");
  });

  it("can be raised on the same Match after a rejection", async () => {
    await settle({ action: "reject" });
    expect(settledAs().data.status).toBe("rejected"); // no longer one of the Match's open ones
    const participants = FOUR.map((p) => ({ playerId: p.playerId! }));
    const match = { enteredByUserId: "user-gray", voidedAt: null, matchDate: PLAYED, participants, disputes: [] };
    expect(disputeBar(match, { userId: "user-me", playerId: ME.id }, now)).toBeNull();
  });
});
