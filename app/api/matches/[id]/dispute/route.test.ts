/**
 * @jest-environment node
 *
 * POST /api/matches/[id]/dispute — raising a Dispute (#47).
 */

jest.mock("next/server", () => ({ ...jest.requireActual("next/server"), after: jest.fn() }));
jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/email", () => ({ sendDisputeNotification: jest.fn() }));
jest.mock("@/lib/services/recompute", () => ({ runRecompute: jest.fn() }));
jest.mock("@/lib/db", () => ({
  prisma: {
    user: { findUnique: jest.fn(), findMany: jest.fn() },
    player: { findMany: jest.fn(), findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
    match: { findUnique: jest.fn(), findFirst: jest.fn(), findMany: jest.fn(), create: jest.fn(), update: jest.fn() },
    dispute: { create: jest.fn() },
    auditEvent: { create: jest.fn() },
    $transaction: jest.fn(),
  },
}));

import { NextRequest, after } from "next/server";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { clubRoleTable, type HeldRole } from "@/lib/testing/club-role-table";
import { sendDisputeNotification } from "@/lib/email";
import { runRecompute } from "@/lib/services/recompute";
import { KNOWN_PLAYERS, ME, ME_USER, OPP1, OPP2, OTHER1, OTHER2, OUTSIDER, PARTNER, at, id, membersById, type PlayerLookup, type Slot } from "../../test-fixtures";
import { POST } from "./route";

const NOW = "2026-12-18T20:00:00.000Z"; // 3 pm on Friday, Dec 18 in New York

/** Avery & Blake beat Casey & Drew 11–9, recorded by Gray. */
function recordedMatch(over: object = {}) {
  const seat = (p: { id: string; displayName: string }, team: number) => ({
    playerId: p.id,
    team,
    player: { displayName: p.displayName },
  });
  return {
    enteredByUserId: "user-gray",
    clubId: "founders-club",
    club: { name: "Founders Club" },
    voidedAt: null,
    matchDate: new Date("2026-12-18T18:00:00Z"),
    tag: "Tuesday Ladder",
    enteredBy: { displayName: "Gray" },
    participants: [seat(ME, 1), seat(PARTNER, 1), seat(OPP1, 2), seat(OPP2, 2)],
    games: [{ team1Score: 11, team2Score: 9 }],
    disputes: [],
    ...over,
  };
}

interface Body {
  team1?: Slot[];
  team2?: Slot[];
  score?: { team1: unknown; team2: unknown };
  note?: unknown;
}

/** The right result: the same Players, but we lost 9–11. */
const PROPOSAL: Required<Omit<Body, "note">> = {
  team1: [{ me: true }, id(PARTNER.id)],
  team2: [id(OPP1.id), id(OPP2.id)],
  score: { team1: 9, team2: 11 },
};

const dispute = (over: Body = {}) =>
  POST(
    new NextRequest("http://localhost/api/matches/m1/dispute", {
      method: "POST",
      body: JSON.stringify({ ...PROPOSAL, ...over }),
    }),
    { params: Promise.resolve({ id: "m1" }) },
  );

const recorded = (over: object = {}) =>
  jest.mocked(prisma.match.findUnique).mockResolvedValue(recordedMatch(over) as never);

const signedInWith = (player: { id: string; deletedAt: Date | null } | null) =>
  jest.mocked(prisma.user.findUnique).mockResolvedValue({ player } as never);

let afterTasks: (() => unknown)[];
const runAfterTasks = async () => {
  for (const task of afterTasks) await task();
};

const created = () => jest.mocked(prisma.dispute.create).mock.calls[0]![0].data;

async function expectRefused(res: Response, status: number, error: string) {
  expect(res.status).toBe(status);
  expect((await res.json()).error).toBe(error);
  expect(prisma.dispute.create).not.toHaveBeenCalled();
  expect(prisma.auditEvent.create).not.toHaveBeenCalled();
  expect(after).not.toHaveBeenCalled();
}

let roles: HeldRole[];


let sameName: object[] = [];
beforeEach(() => {
  jest.clearAllMocks();
  at(NOW);
  afterTasks = [];
  jest.mocked(after).mockImplementation((task) => void afterTasks.push(task as () => unknown));
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: ME_USER, role: "user" } } as never);
  signedInWith(ME);
  recorded();
  // The Club's Admins (#77), emailed about a new Dispute.
  roles = [
    { userId: "a", role: "admin" },
    { userId: "b", role: "admin" },
  ];
  Object.assign(prisma, { clubRole: clubRoleTable(roles) });
  jest.mocked(prisma.player.findFirst).mockResolvedValue(null);
  sameName = [];
  // Players asked for by id, each a Member of the Match's Club, or the Club's
  // Unclaimed Players with a typed name (#80).
  jest.mocked(prisma.player.findMany).mockImplementation((async (args: PlayerLookup) =>
    args.where.id ? membersById(args) : sameName) as never);
  jest.mocked(prisma.$transaction).mockImplementation((async (fn: (tx: typeof prisma) => unknown) => fn(prisma)) as never);
  jest.mocked(prisma.dispute.create).mockImplementation((async ({ data }: { data: ReturnType<typeof created> }) => {
    const rows = (data.players!.createMany!.data as { team: number; playerId?: string; newName?: string }[]);
    return {
      ...data,
      id: "d1",
      raisedAt: new Date(NOW),
      raisedBy: { displayName: "Avery" },
      players: rows.map((p) => ({
        team: p.team,
        newName: p.newName ?? null,
        player: KNOWN_PLAYERS.find((k) => k.id === p.playerId) ?? null,
      })),
    };
  }) as never);
});
afterEach(() => jest.useRealTimers());

describe("who can raise a Dispute, and when", () => {
  it("needs a signed-in Account", async () => {
    jest.mocked(getServerSession).mockResolvedValue(null);
    expect((await dispute()).status).toBe(401);
    expect(prisma.dispute.create).not.toHaveBeenCalled();
  });

  it.each([
    ["isn't in the Match", { id: OTHER1.id, deletedAt: null }],
    ["has no Player", null],
    ["has a deleted Player", { id: ME.id, deletedAt: new Date(NOW) }],
  ])("refuses an Account that %s", async (_, player) => {
    signedInWith(player);
    await expectRefused(await dispute(), 403, "not_in_match");
  });

  it("refuses an Admin or Scorekeeper who didn't play in it", async () => {
    roles.push({ userId: ME_USER, role: "admin" });
    signedInWith({ id: OTHER1.id, deletedAt: null });
    await expectRefused(await dispute(), 403, "not_in_match");
  });

  it("refuses a Match that doesn't exist", async () => {
    jest.mocked(prisma.match.findUnique).mockResolvedValue(null);
    await expectRefused(await dispute(), 404, "not_found");
  });

  it("refuses a Void Match", async () => {
    recorded({ voidedAt: new Date(NOW) });
    await expectRefused(await dispute(), 409, "void");
  });

  it("refuses a Match with an open Dispute", async () => {
    recorded({ disputes: [{ status: "open" }] });
    await expectRefused(await dispute(), 409, "already_disputed");
    const { select } = jest.mocked(prisma.match.findUnique).mock.calls[0]![0] as { select: { disputes: object } };
    // Settled ones don't count, except one that expired.
    expect(select.disputes).toMatchObject({ where: { status: { in: ["open", "expired"] } } });
  });

  it("refuses the Match's own Recorder, who asks an Admin instead", async () => {
    recorded({ enteredByUserId: ME_USER });
    await expectRefused(await dispute(), 403, "recorded_by_you");
  });

  it("refuses a Match whose last Dispute expired", async () => {
    recorded({ disputes: [{ status: "expired" }] });
    await expectRefused(await dispute(), 409, "expired");
  });

  it("refuses the second of two simultaneous Disputes, which the database stops", async () => {
    jest.mocked(prisma.dispute.create).mockRejectedValue(Object.assign(new Error("unique"), { code: "P2002" }));
    const res = await dispute();
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe("already_disputed");
    expect(after).not.toHaveBeenCalled();
  });

  it("takes one until the end of the 7th Club Day after the match date", async () => {
    recorded({ matchDate: new Date("2026-12-11T05:00:00Z") }); // the first moment of Dec 11 in New York
    expect((await dispute()).status).toBe(201);
  });

  it("refuses it after that, also on a Correction recorded today", async () => {
    recorded({ matchDate: new Date("2026-12-11T04:59:59Z"), createdAt: new Date(NOW) });
    await expectRefused(await dispute(), 403, "too_late");
  });
});

describe("the proposed result", () => {
  it("is saved by Player id, Teams and score, with the note", async () => {
    const res = await dispute({
      team1: [{ me: true }, id(OPP1.id)],
      team2: [id(PARTNER.id), id(OTHER2.id)],
      score: { team1: 11, team2: 7 },
      note: "  Finn played, not Drew. ",
    });

    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ ok: true, disputeId: "d1" });
    expect(created()).toEqual({
      matchId: "m1",
      raisedByUserId: ME_USER,
      team1Score: 11,
      team2Score: 7,
      note: "Finn played, not Drew.",
      players: {
        createMany: {
          data: [
            { team: 1, playerId: ME.id },
            { team: 1, playerId: OPP1.id },
            { team: 2, playerId: PARTNER.id },
            { team: 2, playerId: OTHER2.id },
          ],
        },
      },
    });
  });

  it("may leave out the Player who disputes", async () => {
    expect((await dispute({ team1: [id(OTHER1.id), id(PARTNER.id)] })).status).toBe(201);
  });

  it("keeps a confirmed new name without creating the Player", async () => {
    const res = await dispute({ team2: [id(OPP1.id), { name: " Harper  Lee", confirmed: true }] });

    expect(res.status).toBe(201);
    expect(created().players!.createMany!.data).toContainEqual({ team: 2, newName: "Harper Lee" });
    expect(prisma.player.create).not.toHaveBeenCalled();
  });

  it("uses the Unclaimed Player who already has a confirmed name", async () => {
    sameName = [OTHER2];
    await dispute({ team2: [id(OPP1.id), { name: "finn", confirmed: true }] });
    expect(created().players!.createMany!.data).toContainEqual({ team: 2, playerId: OTHER2.id });
  });

  it.each<[string, Body]>([
    ["a new name that isn't confirmed", { team2: [id(OPP1.id), { name: "Harper" }] }],
    ["a Player who doesn't exist", { team2: [id(OPP1.id), id("gone")] }],
    ["a Player of another Club", { team2: [id(OPP1.id), id(OUTSIDER.id)] }],
    ["the same Player twice", { team2: [id(OPP1.id), id(OPP1.id)] }],
    ["a tied score", { score: { team1: 9, team2: 9 } }],
    ["a score that isn't a whole number", { score: { team1: 9, team2: "11" } }],
  ])("refuses %s", async (_, body) => {
    await expectRefused(await dispute(body), 422, "invalid_matches");
  });

  it("refuses the result as it was recorded, also with the Teams turned around", async () => {
    await expectRefused(await dispute({ score: { team1: 11, team2: 9 } }), 422, "unchanged");
    const turned = { team1: PROPOSAL.team2, team2: PROPOSAL.team1, score: { team1: 9, team2: 11 } };
    await expectRefused(await dispute(turned), 422, "unchanged");
  });

  it.each<[string, Body]>([
    ["a missing Player", { team1: [{ me: true }] }],
    ["a missing score", { score: undefined }],
    ["a note that's too long", { note: "x".repeat(501) }],
    ["a note that isn't text", { note: 5 }],
  ])("refuses %s", async (_, body) => {
    await expectRefused(await dispute(body), 400, "invalid_request");
  });
});

describe("what raising it does", () => {
  it("writes an audit event", async () => {
    await dispute();
    expect(jest.mocked(prisma.auditEvent.create).mock.calls[0]![0].data).toMatchObject({
      entityType: "Match",
      entityId: "m1",
      actionType: "raise_dispute",
      adminUserId: ME_USER,
      metadata: { disputeId: "d1" },
    });
  });

  it("leaves the Match, its Players and Ratings alone", async () => {
    await dispute();
    await runAfterTasks();
    expect(prisma.match.update).not.toHaveBeenCalled();
    expect(prisma.match.create).not.toHaveBeenCalled();
    expect(prisma.player.update).not.toHaveBeenCalled();
    expect(runRecompute).not.toHaveBeenCalled();
  });

  it("emails the Admins after the response", async () => {
    await dispute({ note: "We lost" });
    expect(sendDisputeNotification).not.toHaveBeenCalled();

    await runAfterTasks();
    expect(sendDisputeNotification).toHaveBeenCalledTimes(1);
    expect(sendDisputeNotification).toHaveBeenCalledWith({
      matchId: "m1",
      event: "Tuesday Ladder",
      recordedBy: "Gray",
      recordedResult: "Avery & Blake beat Casey & Drew 11–9",
      raisedBy: "Avery",
      proposedResult: "Casey & Drew beat Avery & Blake 11–9",
      note: "We lost",
      club: "Founders Club",
      adminEmails: ["a@example.test", "b@example.test"],
    });
  });

  it("emails the Admins of the Match's Club, naming it (#82)", async () => {
    recorded({ clubId: "club-harbour", club: { name: "Harbour" } });
    roles.push({ userId: "h", role: "admin", clubId: "club-harbour" });
    await dispute();
    await runAfterTasks();
    expect(sendDisputeNotification).toHaveBeenCalledWith(
      expect.objectContaining({ club: "Harbour", adminEmails: ["h@example.test"] }),
    );
  });

  it("is still raised when the email fails", async () => {
    const log = jest.spyOn(console, "error").mockImplementation(() => {});
    jest.mocked(sendDisputeNotification).mockRejectedValueOnce(new Error("down"));
    expect((await dispute()).status).toBe(201);
    await expect(runAfterTasks()).resolves.toBeUndefined();
    expect(log).toHaveBeenCalled();
  });
});
