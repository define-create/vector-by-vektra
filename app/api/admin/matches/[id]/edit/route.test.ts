/**
 * Tests for POST /api/admin/matches/[id]/edit
 *
 * Covers:
 *  1. Returns 200 with newMatchId on successful edit
 *  2. Returns 404 when match not found
 *  3. Returns 409 when match is already voided
 *  4. Returns 403 when caller is not admin
 *  5. Transaction is NOT called when 404/409 returned
 */

import { NextRequest } from "next/server";

// ---------------------------------------------------------------------------
// Module mocks — must appear before imports of the mocked modules
// ---------------------------------------------------------------------------

jest.mock("next/cache", () => ({ revalidateTag: jest.fn() }));
jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/services/audit", () => ({ writeAuditEvent: jest.fn().mockResolvedValue(undefined) }));
jest.mock("@/lib/services/recompute", () => ({
  runRecompute: jest.fn().mockResolvedValue({ ratingsDeferred: false }),
}));
jest.mock("@/lib/db", () => ({
  prisma: {
    match: { findUnique: jest.fn() },
    $transaction: jest.fn(),
  },
}));

// ---------------------------------------------------------------------------
// Imports after mocks
// ---------------------------------------------------------------------------

import { POST } from "./route";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { clubRoleTable, withAccountReads, withClubMembers } from "@/lib/testing/club-role-table";

// The Admin holds the Founders Club's Admin role (#77); everyone else holds none.
beforeEach(() => Object.assign(prisma, { clubRole: clubRoleTable([{ userId: "admin-user-id", role: "admin" }]), user: withAccountReads(prisma.user), player: withClubMembers(), club: { findUnique: jest.fn(async () => ({ timeZone: "America/New_York" })) } }));
import { fakeEvents } from "@/lib/services/fake-events";
import { runRecompute } from "@/lib/services/recompute";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const ADMIN_SESSION = {
  user: { id: "admin-user-id", role: "admin" },
};

const ORIGINAL_MATCH = {
  id: "match-original-id",
  voidedAt: null,
  matchDate: new Date("2026-04-11T12:00:00.000Z"),
  tag: "April 11 new",
  clubId: "founders-club",
};

const VALID_BODY = {
  team1: ["player-1", "player-2"],
  team2: ["player-3", "player-4"],
  games: [
    { gameOrder: 1, team1Score: 11, team2Score: 7 },
    { gameOrder: 2, team1Score: 11, team2Score: 9 },
  ],
  tag: "April 11 new",
  matchDate: "2026-04-11",
};

function makeRequest(id: string, body: unknown) {
  return new NextRequest(`http://localhost/api/admin/matches/${id}/edit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("POST /api/admin/matches/[id]/edit", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns 403 when caller is not admin", async () => {
    (getServerSession as jest.Mock).mockResolvedValue({
      user: { id: "regular-user", role: "user" },
    });

    const res = await POST(makeRequest("match-original-id", VALID_BODY), {
      params: Promise.resolve({ id: "match-original-id" }),
    });

    expect(res.status).toBe(403);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("returns 404 when match is not found", async () => {
    (getServerSession as jest.Mock).mockResolvedValue(ADMIN_SESSION);
    (prisma.match.findUnique as jest.Mock).mockResolvedValue(null);

    const res = await POST(makeRequest("nonexistent-id", VALID_BODY), {
      params: Promise.resolve({ id: "nonexistent-id" }),
    });

    expect(res.status).toBe(404);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("returns 409 when match is already voided", async () => {
    (getServerSession as jest.Mock).mockResolvedValue(ADMIN_SESSION);
    (prisma.match.findUnique as jest.Mock).mockResolvedValue({
      ...ORIGINAL_MATCH,
      voidedAt: new Date("2026-04-10T10:00:00.000Z"),
    });

    const res = await POST(makeRequest("match-original-id", VALID_BODY), {
      params: Promise.resolve({ id: "match-original-id" }),
    });

    expect(res.status).toBe(409);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("returns 200 with newMatchId and triggers recompute on success", async () => {
    (getServerSession as jest.Mock).mockResolvedValue(ADMIN_SESSION);
    (prisma.match.findUnique as jest.Mock).mockResolvedValue(ORIGINAL_MATCH);
    (prisma.$transaction as jest.Mock).mockResolvedValue({ id: "new-match-id" });

    const res = await POST(makeRequest("match-original-id", VALID_BODY), {
      params: Promise.resolve({ id: "match-original-id" }),
    });

    expect(res.status).toBe(200);
    const data = await res.json() as { ok: boolean; newMatchId: string };
    expect(data.ok).toBe(true);
    expect(data.newMatchId).toBe("new-match-id");
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(runRecompute).toHaveBeenCalledTimes(1);
    // Recompute called with "admin" runType and a fromDate
    expect((runRecompute as jest.Mock).mock.calls[0][0]).toBe("admin");
    expect((runRecompute as jest.Mock).mock.calls[0][2]).toBeInstanceOf(Date);
  });

  it("saves the replacement under the existing Event's spelling, and settles an open Dispute", async () => {
    (getServerSession as jest.Mock).mockResolvedValue(ADMIN_SESSION);
    (prisma.match.findUnique as jest.Mock).mockResolvedValue(ORIGINAL_MATCH);
    const events = fakeEvents([{ id: "e1", name: "Sat Social", nameKey: "sat social", createdByUserId: "user-1" }]);
    const dispute = {
      findFirst: jest.fn().mockResolvedValue({ id: "d1" }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    };
    const create = jest.fn(async ({ data }: { data: { tag: string | null } }) => ({ id: "new", tag: data.tag }));
    (prisma.$transaction as jest.Mock).mockImplementation(async (fn: (tx: unknown) => unknown) =>
      fn({ event: events.table, match: { update: jest.fn(), create }, dispute, auditEvent: { create: jest.fn() } }));

    const res = await POST(makeRequest("match-original-id", { ...VALID_BODY, tag: "SAT  social" }), {
      params: Promise.resolve({ id: "match-original-id" }),
    });

    expect(res.status).toBe(200);
    expect(create.mock.calls[0][0].data.tag).toBe("Sat Social");
    expect(events.rows).toHaveLength(1);
    // The edit is how the Admin settled its Dispute.
    expect(dispute.updateMany.mock.calls[0][0]).toMatchObject({
      where: { id: "d1", status: "open" },
      data: { status: "adjusted", settledByUserId: "admin-user-id", correctionMatchId: "new" },
    });
  });

  it("returns 400 when player IDs are not unique", async () => {
    (getServerSession as jest.Mock).mockResolvedValue(ADMIN_SESSION);
    (prisma.match.findUnique as jest.Mock).mockResolvedValue(ORIGINAL_MATCH);

    const dupBody = {
      ...VALID_BODY,
      team1: ["player-1", "player-1"], // duplicate
    };

    const res = await POST(makeRequest("match-original-id", dupBody), {
      params: Promise.resolve({ id: "match-original-id" }),
    });

    expect(res.status).toBe(400);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  describe("in the open Club (#79)", () => {
    const edit = (body: unknown = VALID_BODY) =>
      POST(makeRequest("match-original-id", body), { params: Promise.resolve({ id: "match-original-id" }) });

    beforeEach(() => {
      (getServerSession as jest.Mock).mockResolvedValue(ADMIN_SESSION);
    });

    it("doesn't find a Match in another Club, and changes nothing", async () => {
      (prisma.match.findUnique as jest.Mock).mockResolvedValue({ ...ORIGINAL_MATCH, clubId: "club-harbour" });
      expect((await edit()).status).toBe(404);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it("refuses a Player who isn't in the Club, and changes nothing", async () => {
      (prisma.match.findUnique as jest.Mock).mockResolvedValue(ORIGINAL_MATCH);
      Object.assign(prisma, { player: withClubMembers(undefined, { "player-elsewhere": "club-harbour" }) });
      const res = await edit({ ...VALID_BODY, team2: ["player-3", "player-elsewhere"] });
      expect(res.status).toBe(400);
      expect(((await res.json()) as { error: string }).error).toBe("Every Player must be in this Club.");
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it("puts the replacement in the same Club", async () => {
      (prisma.match.findUnique as jest.Mock).mockResolvedValue(ORIGINAL_MATCH);
      const create = jest.fn(async () => ({ id: "new", tag: null }));
      (prisma.$transaction as jest.Mock).mockImplementation(async (fn: (tx: unknown) => unknown) =>
        fn({
          event: fakeEvents([]).table,
          match: { update: jest.fn(), create },
          dispute: { findFirst: jest.fn().mockResolvedValue(null) },
        }));
      expect((await edit({ ...VALID_BODY, tag: null })).status).toBe(200);
      expect((create.mock.calls[0] as unknown as [{ data: { clubId: string } }])[0].data.clubId).toBe("founders-club");
    });
  });
});
