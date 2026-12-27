/**
 * Merge review requests (#64): Admins list the requests waiting and decide
 * each one once. Approve merges through the Merge service, which still
 * refuses two Players in the same Match; Decline puts an Invite-claimed
 * Player back to Unclaimed. The database is mocked. Every name is made up.
 */

import { NextRequest } from "next/server";

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("next/cache", () => ({ revalidateTag: jest.fn() }));
jest.mock("@/lib/services/audit", () => ({ writeAuditEvent: jest.fn() }));

/** What the Merge service touches inside its transaction. */
const tx = {
  matchParticipant: { findFirst: jest.fn(), updateMany: jest.fn() },
  ratingSnapshot: { updateMany: jest.fn() },
  disputePlayer: { updateMany: jest.fn() },
  givenBadge: { updateMany: jest.fn(), findMany: jest.fn(async () => []), update: jest.fn() },
  rosterEntry: { findMany: jest.fn(), updateMany: jest.fn() },
  clubMember: { findMany: jest.fn(), updateMany: jest.fn() },
  player: { updateMany: jest.fn(), findUnique: jest.fn() },
  user: { findUnique: jest.fn() },
  match: { updateMany: jest.fn() },
};

jest.mock("@/lib/db", () => ({ prisma: {} }));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { clubRoleTable, openClubTable, withAccountReads } from "@/lib/testing/club-role-table";

// The Admin holds the Founders Club's Admin role (#77); everyone else holds none.
beforeEach(() => Object.assign(prisma, { clubRole: clubRoleTable([{ userId: "u-admin", role: "admin" }]), club: openClubTable(), user: withAccountReads(prisma.user) }));
import { writeAuditEvent } from "@/lib/services/audit";
import { GET } from "./route";
import { POST } from "./[id]/route";

interface Request {
  id: string;
  /** Null when the Players share no Club: the Vector Team decides (#82). */
  clubId: string | null;
  keepUserId: string;
  keepPlayerId: string;
  mergeUserId: string | null;
  mergePlayerId: string;
  inviteClaimed: boolean;
  reason: string;
  createdAt: Date;
  decidedAt: Date | null;
  decidedByUserId: string | null;
  approved: boolean | null;
}

let requests: Request[];
/** The merge side's Account: retired once its work moved to the keep side's Account (#65). */
let mergeUserRetiredAt: Date | null;
let players: Record<string, { id: string; displayName: string; userId: string | null; claimed: boolean; deletedAt: Date | null }>;

const aRequest = (over: Partial<Request> = {}): Request => ({
  id: "req-1",
  clubId: "founders-club",
  keepUserId: "u-sam",
  keepPlayerId: "p-sam",
  mergeUserId: "u-guest",
  mergePlayerId: "p-sam-invite",
  inviteClaimed: true,
  reason: "The Guest claimed a Player with an Invite, and the Account already has a Player with history.",
  createdAt: new Date("2026-12-20T15:00:00.000Z"),
  decidedAt: null,
  decidedByUserId: null,
  approved: null,
  ...over,
});

/** An Account on the Vector Team, with the Founders Club open. */
function asVectorTeam() {
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: "u-team", role: "user" } } as never);
  Object.assign(prisma, { user: { findUnique: jest.fn(async () => ({ openClubId: null, vectorTeamSince: new Date() })) } });
}

function signIn(role: "admin" | "user" | null) {
  jest.mocked(getServerSession).mockResolvedValue(role && ({ user: { id: `u-${role}`, role } } as never));
}

const decide = (id: string, body: unknown) =>
  POST(
    new NextRequest(`http://localhost/api/admin/merge-requests/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  );

/** A Player as the list reads it, with their Matches, newest first. */
const listed = (id: string, name: string, matches: { id: string; date: string; vs: string }[]) => ({
  id,
  displayName: name,
  _count: { matchParticipants: matches.length },
  matchParticipants: matches.map((m) => ({
    match: {
      id: m.id,
      matchDate: new Date(m.date),
      participants: [
        { team: 1, player: { id, displayName: name } },
        { team: 1, player: { id: "p-jo", displayName: "Jo" } },
        { team: 2, player: { id: "p-x", displayName: m.vs } },
        { team: 2, player: { id: "p-y", displayName: "Kit" } },
      ],
      games: [{ team1Score: 11, team2Score: 7 }],
    },
  })),
});

/** player.updateMany, honouring the conditions the code sets. */
async function updatePlayers({ where, data }: { where: { id: string; userId?: string | null; deletedAt?: null }; data: object }) {
  const p = players[where.id];
  if (!p) return { count: 0 };
  if (where.deletedAt === null && p.deletedAt) return { count: 0 };
  if (where.userId !== undefined && p.userId !== where.userId) return { count: 0 };
  Object.assign(p, data);
  return { count: 1 };
}

beforeEach(() => {
  jest.clearAllMocks();
  signIn("admin");
  requests = [aRequest()];
  players = {
    "p-sam": { id: "p-sam", displayName: "Sam Rivera", userId: "u-sam", claimed: true, deletedAt: null },
    "p-sam-invite": { id: "p-sam-invite", displayName: "Sam R", userId: "u-guest", claimed: true, deletedAt: null },
  };
  tx.matchParticipant.findFirst.mockResolvedValue(null);
  tx.rosterEntry.findMany.mockResolvedValue([]);
  tx.clubMember.findMany.mockResolvedValue([]);
  tx.player.updateMany.mockImplementation(updatePlayers);
  tx.player.findUnique.mockImplementation(async ({ where }) => players[where.id] ?? null);
  mergeUserRetiredAt = null;
  tx.user.findUnique.mockImplementation(async ({ where }) =>
    where.id === "u-guest" ? { id: "u-guest", guestSince: new Date("2026-12-18"), retiredAt: mergeUserRetiredAt } : null,
  );

  Object.assign(prisma, {
    // An Account off the Vector Team, with the Founders Club open.
    user: { findUnique: jest.fn(async () => ({ openClubId: null, vectorTeamSince: null, player: { deletedAt: null, clubMemberships: [{ clubId: "founders-club" }] }, clubRoles: [] })) },
    $transaction: jest.fn(async (fn: (t: unknown) => unknown) => fn({ ...tx, mergeRequest: prisma.mergeRequest, auditEvent: {} })),
    player: {
      findUnique: jest.fn(async ({ where }) => players[where.id] ?? null),
      updateMany: jest.fn(updatePlayers),
    },
    mergeRequest: {
      findMany: jest.fn(async ({ where }) =>
        requests
          .filter((r) => (where.OR ?? [where]).some((w: { clubId: string | null }) => r.clubId === w.clubId))
          .filter((r) => r.decidedAt === null)
          .map((r) => ({
            id: r.id,
            reason: r.reason,
            createdAt: r.createdAt,
            inviteClaimed: r.inviteClaimed,
            keepUser: { displayName: "Sam Rivera" },
            mergeUser: r.mergeUserId ? { displayName: "Sam R", guestSince: new Date("2026-12-18") } : null,
            keepPlayer: listed("p-sam", "Sam Rivera", [
              { id: "m-2", date: "2026-12-19T23:00:00.000Z", vs: "Lee" },
              { id: "m-1", date: "2026-12-12T23:00:00.000Z", vs: "Max" },
            ]),
            mergePlayer: listed("p-sam-invite", "Sam R", [{ id: "m-3", date: "2026-11-30T23:00:00.000Z", vs: "Ash" }]),
          })),
      ),
      findUnique: jest.fn(async ({ where }) => requests.find((r) => r.id === where.id) ?? null),
      updateMany: jest.fn(async ({ where, data }) => {
        const r = requests.find(
          (x) =>
            x.id === where.id &&
            (where.decidedAt !== null || x.decidedAt === null) &&
            (where.decidedByUserId === undefined || x.decidedByUserId === where.decidedByUserId),
        );
        if (!r) return { count: 0 };
        Object.assign(r, data);
        return { count: 1 };
      }),
    },
  });
});

describe("who can see and decide requests", () => {
  it.each([
    ["signed out", null],
    ["not an Admin", "user"],
  ] as const)("refuses someone %s", async (_who, role) => {
    signIn(role);
    expect((await GET()).status).toBe(403);
    expect((await decide("req-1", { decision: "approve" })).status).toBe(403);
    expect(requests[0].decidedAt).toBeNull();
  });
});

describe("the list", () => {
  it("shows each waiting request with both Players, their Accounts and their Matches", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    const { requests: list } = await res.json();
    expect(list).toEqual([
      {
        id: "req-1",
        reason: "The Guest claimed a Player with an Invite, and the Account already has a Player with history.",
        createdAt: "2026-12-20T15:00:00.000Z",
        keep: {
          playerId: "p-sam",
          name: "Sam Rivera",
          account: "Sam Rivera",
          guest: false,
          inviteClaimed: false,
          matchCount: 2,
          matches: [
            { id: "m-2", date: "2026-12-19T23:00:00.000Z", result: "Jo & Sam Rivera beat Kit & Lee 11–7" },
            { id: "m-1", date: "2026-12-12T23:00:00.000Z", result: "Jo & Sam Rivera beat Kit & Max 11–7" },
          ],
        },
        merge: {
          playerId: "p-sam-invite",
          name: "Sam R",
          account: "Sam R",
          guest: true,
          inviteClaimed: true,
          matchCount: 1,
          matches: [{ id: "m-3", date: "2026-11-30T23:00:00.000Z", result: "Jo & Sam R beat Ash & Kit 11–7" }],
        },
      },
    ]);
  });

  it("lists only the open Club's requests, not another Club's or the Vector Team's (#82)", async () => {
    requests.push(aRequest({ id: "req-harbour", clubId: "club-harbour" }), aRequest({ id: "req-team", clubId: null }));
    expect((await (await GET()).json()).requests.map((r: { id: string }) => r.id)).toEqual(["req-1"]);
  });

  it("shows the Vector Team the requests whose Players share no Club too (#82)", async () => {
    requests.push(aRequest({ id: "req-harbour", clubId: "club-harbour" }), aRequest({ id: "req-team", clubId: null }));
    asVectorTeam();
    expect((await (await GET()).json()).requests.map((r: { id: string }) => r.id)).toEqual(["req-1", "req-team"]);
  });

  it("asks only for the Founders Club's requests still waiting, the oldest first", async () => {
    await GET();
    expect(prisma.mergeRequest.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { clubId: "founders-club", decidedAt: null }, orderBy: { createdAt: "asc" } }),
    );
  });

  it("leaves out decided requests", async () => {
    requests[0].decidedAt = new Date();
    expect((await (await GET()).json()).requests).toEqual([]);
  });
});

describe("deciding in the right Club (#82)", () => {
  it("treats another Club's request, or the Vector Team's, as not found, and leaves it waiting", async () => {
    requests.push(aRequest({ id: "req-harbour", clubId: "club-harbour" }), aRequest({ id: "req-team", clubId: null }));
    for (const id of ["req-harbour", "req-team"]) expect((await decide(id, { decision: "decline" })).status).toBe(404);
    expect(requests.every((r) => r.decidedAt === null)).toBe(true);
  });

  it("lets the Vector Team decide a request whose Players share no Club", async () => {
    requests = [aRequest({ clubId: null })];
    asVectorTeam();
    expect((await decide("req-1", { decision: "decline" })).status).toBe(200);
    expect(requests[0]).toMatchObject({ decidedByUserId: "u-team", approved: false });
  });
});

describe("Approve", () => {
  it("merges the Player into the Account's Player and closes the request", async () => {
    const res = await decide("req-1", { decision: "approve" });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, message: "Merged Sam R into Sam Rivera." });
    expect(tx.matchParticipant.updateMany).toHaveBeenCalledWith({
      where: { playerId: "p-sam-invite" },
      data: { playerId: "p-sam" },
    });
    expect(players["p-sam-invite"].deletedAt).toEqual(expect.any(Date));
    expect(requests[0]).toMatchObject({ decidedAt: expect.any(Date), decidedByUserId: "u-admin", approved: true });
    expect(writeAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        actionType: "merge_player",
        entityId: "p-sam",
        adminUserId: "u-admin",
        metadata: expect.objectContaining({ mergeRequestId: "req-1", keepId: "p-sam", mergeId: "p-sam-invite" }),
      }),
      expect.anything(),
    );
  });

  it("gives the Account the Matches its retired Guest recorded (#65)", async () => {
    mergeUserRetiredAt = new Date("2026-12-24");

    await decide("req-1", { decision: "approve" });

    expect(tx.match.updateMany).toHaveBeenCalledWith({ where: { enteredByUserId: "u-guest" }, data: { enteredByUserId: "u-sam" } });
  });

  it("leaves the Recorder alone when the merge side's Account is still in use", async () => {
    await decide("req-1", { decision: "approve" });

    expect(tx.match.updateMany).not.toHaveBeenCalled();
  });

  it("still refuses two Players in the same Match, says so, and leaves the request waiting", async () => {
    tx.matchParticipant.findFirst.mockResolvedValue({ matchId: "m-shared" });

    const res = await decide("req-1", { decision: "approve" });

    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe(
      "Sam Rivera and Sam R played in the same Match, so they can't be merged: one Player would be in that Match twice.",
    );
    expect(players["p-sam-invite"].deletedAt).toBeNull();
    expect(requests[0]).toMatchObject({ decidedAt: null, decidedByUserId: null, approved: null });
    expect(writeAuditEvent).not.toHaveBeenCalled();
    expect(tx.match.updateMany).not.toHaveBeenCalled();
  });
  it("leaves the request waiting when the merge fails part-way, so it can be tried again", async () => {
    tx.matchParticipant.findFirst.mockRejectedValue(new Error("connection lost"));
    jest.spyOn(console, "error").mockImplementation(() => {});

    const res = await decide("req-1", { decision: "approve" });

    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe("The request wasn't decided. Please try again.");
    expect(requests[0]).toMatchObject({ decidedAt: null, decidedByUserId: null, approved: null });
    expect(writeAuditEvent).not.toHaveBeenCalled();
  });
});

describe("Decline", () => {
  it("puts the Invite-claimed Player back to Unclaimed, leaves the Account's Player alone, and closes the request", async () => {
    const res = await decide("req-1", { decision: "decline" });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, message: "Declined. Sam R is Unclaimed again." });
    expect(players["p-sam-invite"]).toMatchObject({ userId: null, claimed: false, claimedAt: null, deletedAt: null });
    expect(players["p-sam"]).toMatchObject({ userId: "u-sam", claimed: true, deletedAt: null });
    expect(tx.matchParticipant.updateMany).not.toHaveBeenCalled();
    expect(requests[0]).toMatchObject({ decidedAt: expect.any(Date), decidedByUserId: "u-admin", approved: false });
    expect(writeAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        actionType: "unclaim_profile",
        entityId: "p-sam-invite",
        metadata: expect.objectContaining({ mergeRequestId: "req-1", unclaimedUserId: "u-guest" }),
      }),
      expect.anything(),
    );
  });

  it("changes no Player when the request's Player wasn't claimed with an Invite", async () => {
    requests[0] = aRequest({ inviteClaimed: false });

    const res = await decide("req-1", { decision: "decline" });

    expect(await res.json()).toEqual({ ok: true, message: "Declined." });
    expect(players["p-sam-invite"]).toMatchObject({ userId: "u-guest", claimed: true });
    expect(requests[0].approved).toBe(false);
  });

  it("puts the Player back to Unclaimed when its Guest was retired, so no one is left holding it (#65)", async () => {
    requests[0] = aRequest({ inviteClaimed: false });
    mergeUserRetiredAt = new Date("2026-12-24");

    const res = await decide("req-1", { decision: "decline" });

    expect(await res.json()).toEqual({ ok: true, message: "Declined. Sam R is Unclaimed again." });
    expect(players["p-sam-invite"]).toMatchObject({ userId: null, claimed: false });
  });
});

describe("deciding once", () => {
  it.each([
    ["approve", "approve"],
    ["approve", "decline"],
    ["decline", "approve"],
    ["decline", "decline"],
  ])("refuses to %s a request already decided with %s", async (first, second) => {
    await decide("req-1", { decision: first });
    jest.mocked(writeAuditEvent).mockClear();
    tx.matchParticipant.updateMany.mockClear();

    const res = await decide("req-1", { decision: second });

    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe("This request was already decided.");
    expect(requests[0].approved).toBe(first === "approve");
    expect(tx.matchParticipant.updateMany).not.toHaveBeenCalled();
    expect(writeAuditEvent).not.toHaveBeenCalled();
  });

  it("answers 404 for a request that doesn't exist", async () => {
    expect((await decide("req-nope", { decision: "approve" })).status).toBe(404);
  });

  it("answers 400 without a decision", async () => {
    expect((await decide("req-1", { decision: "maybe" })).status).toBe(400);
    expect(requests[0].decidedAt).toBeNull();
  });
});
