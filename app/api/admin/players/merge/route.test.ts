/**
 * Admin Merge (#57) goes through the shared Merge service, which refuses two
 * Players who appear in the same Match: merging them would put one Player on
 * both Teams. Every name is made up.
 */

import { NextRequest } from "next/server";

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/services/audit", () => ({ writeAuditEvent: jest.fn() }));

const tx = {
  matchParticipant: { findFirst: jest.fn(), updateMany: jest.fn() },
  ratingSnapshot: { updateMany: jest.fn() },
  disputePlayer: { updateMany: jest.fn() },
  givenBadge: { updateMany: jest.fn(), findMany: jest.fn(async () => []), update: jest.fn() },
  rosterEntry: { findMany: jest.fn(), updateMany: jest.fn() },
  clubMember: { findMany: jest.fn(), updateMany: jest.fn() },
  player: { updateMany: jest.fn() },
};

jest.mock("@/lib/db", () => ({
  prisma: {
    player: { findUnique: jest.fn() },
    $transaction: jest.fn(async (fn: (t: unknown) => unknown) => fn(tx)),
  },
}));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { clubRoleTable, openClubTable, withAccountReads, withClubMembers } from "@/lib/testing/club-role-table";

// The Admin holds the Founders Club's Admin role (#77); everyone else holds none.
beforeEach(() => Object.assign(prisma, { clubRole: clubRoleTable([{ userId: "admin-1", role: "admin" }]), club: openClubTable(), user: withAccountReads(prisma.user), player: withClubMembers(prisma.player) }));
import { writeAuditEvent } from "@/lib/services/audit";
import { POST } from "./route";

const players: Record<string, { id: string; displayName: string; deletedAt: Date | null }> = {
  keep: { id: "keep", displayName: "Riley", deletedAt: null },
  dupe: { id: "dupe", displayName: "riley", deletedAt: null },
};

function merge(body: unknown) {
  return POST(
    new NextRequest("http://localhost/api/admin/players/merge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: "admin-1", role: "admin" } } as never);
  (prisma.player.findUnique as jest.Mock).mockImplementation(async ({ where }) => players[where.id] ?? null);
  tx.matchParticipant.findFirst.mockResolvedValue(null);
  tx.rosterEntry.findMany.mockResolvedValue([]);
  tx.clubMember.findMany.mockResolvedValue([]);
  tx.player.updateMany.mockResolvedValue({ count: 1 });
});

it("moves everything from the merged Player to the kept one and retires the merged one", async () => {
  const res = await merge({ keepId: "keep", mergeId: "dupe" });

  expect(res.status).toBe(200);
  for (const model of [tx.matchParticipant, tx.ratingSnapshot, tx.disputePlayer]) {
    expect(model.updateMany).toHaveBeenCalledWith({ where: { playerId: "dupe" }, data: { playerId: "keep" } });
  }
  // Their Badges come unchosen, so the kept Player's choices stay (#111).
  expect(tx.givenBadge.updateMany).toHaveBeenCalledWith({ where: { playerId: "dupe" }, data: { playerId: "keep", chosenAt: null } });
  expect(tx.rosterEntry.updateMany).toHaveBeenCalledWith(
    expect.objectContaining({ data: { playerId: "keep" } }),
  );
  expect(tx.player.updateMany).toHaveBeenCalledWith({ where: { id: "dupe", deletedAt: null }, data: { deletedAt: expect.any(Date) } });
  expect(writeAuditEvent).toHaveBeenCalled();
});

it("moves the merged Player's Club memberships, except in Clubs the kept Player is already in (#58)", async () => {
  tx.clubMember.findMany.mockResolvedValue([{ clubId: "founders-club" }]);

  await merge({ keepId: "keep", mergeId: "dupe" });

  expect(tx.clubMember.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { playerId: "keep" } }));
  expect(tx.clubMember.updateMany).toHaveBeenCalledWith({
    where: { playerId: "dupe", clubId: { notIn: ["founders-club"] } },
    data: { playerId: "keep" },
  });
});

it("refuses two Players who played in the same Match, and changes nothing", async () => {
  tx.matchParticipant.findFirst.mockResolvedValue({ id: "mp-1", matchId: "match-1" });

  const res = await merge({ keepId: "keep", mergeId: "dupe" });

  expect(res.status).toBe(409);
  expect((await res.json()).error).toMatch(/same Match/);
  expect(tx.matchParticipant.updateMany).not.toHaveBeenCalled();
  expect(tx.player.updateMany).not.toHaveBeenCalled();
  expect(writeAuditEvent).not.toHaveBeenCalled();
});

it("looks for a shared Match between exactly these two Players", async () => {
  await merge({ keepId: "keep", mergeId: "dupe" });

  expect(tx.matchParticipant.findFirst).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { playerId: "keep", match: { participants: { some: { playerId: "dupe" } } } },
    }),
  );
});

it.each([
  [{ keepId: "keep", mergeId: "keep" }, 400],
  [{ keepId: "keep" }, 400],
  [{ keepId: "keep", mergeId: "ghost" }, 404],
])("refuses %p", async (body, status) => {
  const res = await merge(body);
  expect(res.status).toBe(status);
  expect(tx.player.updateMany).not.toHaveBeenCalled();
});

it("refuses a Player who was already merged away", async () => {
  players.gone = { id: "gone", displayName: "Old", deletedAt: new Date() };
  const res = await merge({ keepId: "keep", mergeId: "gone" });
  expect(res.status).toBe(409);
});

it("refuses to merge into a Player who was already merged away", async () => {
  players.gone = { id: "gone", displayName: "Old", deletedAt: new Date() };
  const res = await merge({ keepId: "gone", mergeId: "dupe" });
  expect(res.status).toBe(409);
  expect(tx.matchParticipant.updateMany).not.toHaveBeenCalled();
});

it("moves nothing when another Merge retired the merged Player first", async () => {
  tx.player.updateMany.mockResolvedValue({ count: 0 });
  const res = await merge({ keepId: "keep", mergeId: "dupe" });
  expect(res.status).toBe(409);
  expect(tx.matchParticipant.updateMany).not.toHaveBeenCalled();
  expect(writeAuditEvent).not.toHaveBeenCalled();
});

it("is for Admins only", async () => {
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: "user-1", role: "user" } } as never);
  const res = await merge({ keepId: "keep", mergeId: "dupe" });
  expect(res.status).toBe(403);
});

it("doesn't find a Player in another Club than the open one, and merges nothing (#79)", async () => {
  Object.assign(prisma, { player: withClubMembers(prisma.player, { dupe: "club-harbour" }) });
  const res = await merge({ keepId: "keep", mergeId: "dupe" });
  expect(res.status).toBe(404);
  expect(tx.matchParticipant.updateMany).not.toHaveBeenCalled();
  expect(writeAuditEvent).not.toHaveBeenCalled();
});
