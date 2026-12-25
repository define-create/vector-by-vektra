/**
 * @jest-environment node
 *
 * POST /api/admin/matches/[id]/void — it also settles an open Dispute (#48).
 */

jest.mock("next/cache", () => ({ revalidateTag: jest.fn() }));
jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/services/recompute", () => ({ runRecompute: jest.fn().mockResolvedValue({}) }));
jest.mock("@/lib/db", () => ({
  prisma: {
    match: { findUnique: jest.fn(), update: jest.fn() },
    dispute: { findFirst: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    auditEvent: { create: jest.fn() },
    $transaction: jest.fn(),
  },
}));

import { NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { clubRoleTable, openClubTable, withAccountReads } from "@/lib/testing/club-role-table";

// The Admin holds the Founders Club's Admin role (#77); everyone else holds none.
beforeEach(() => Object.assign(prisma, { clubRole: clubRoleTable([{ userId: "admin", role: "admin" }]), club: openClubTable(), user: withAccountReads(prisma.user) }));
import { POST } from "./route";

const voidIt = () =>
  POST(new NextRequest("http://localhost/api/admin/matches/m1/void", { method: "POST" }), {
    params: Promise.resolve({ id: "m1" }),
  });
const actions = () => jest.mocked(prisma.auditEvent.create).mock.calls.map(([{ data }]) => data.actionType);

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: "admin", role: "admin" } } as never);
  jest.mocked(prisma.match.findUnique).mockResolvedValue({ id: "m1", voidedAt: null, tag: null, clubId: "founders-club" } as never);
  jest.mocked(prisma.$transaction).mockImplementation((async (fn: (tx: typeof prisma) => unknown) => fn(prisma)) as never);
});

it("settles the Match's open Dispute, without a Correction", async () => {
  jest.mocked(prisma.dispute.findFirst).mockResolvedValue({ id: "d1" } as never);
  expect((await voidIt()).status).toBe(200);
  expect(prisma.match.update).toHaveBeenCalledWith({ where: { id: "m1" }, data: { voidedAt: expect.any(Date) } });
  expect(jest.mocked(prisma.dispute.updateMany).mock.calls[0]![0]).toMatchObject({
    where: { id: "d1", status: "open" },
    data: { status: "adjusted", settledByUserId: "admin", correctionMatchId: null },
  });
  expect(actions()).toEqual(["settle_dispute", "void_match"]);
});

it("voids a Match that isn't disputed", async () => {
  jest.mocked(prisma.dispute.findFirst).mockResolvedValue(null);
  expect((await voidIt()).status).toBe(200);
  expect(prisma.dispute.updateMany).not.toHaveBeenCalled();
  expect(actions()).toEqual(["void_match"]);
});

it("doesn't find a Match in another Club than the open one, and changes nothing (#79)", async () => {
  jest.mocked(prisma.match.findUnique).mockResolvedValue({ id: "m1", voidedAt: null, tag: null, clubId: "club-harbour" } as never);
  expect((await voidIt()).status).toBe(404);
  expect(prisma.match.update).not.toHaveBeenCalled();
  expect(prisma.auditEvent.create).not.toHaveBeenCalled();
});

it("records the void in the open Club's audit log (#79)", async () => {
  jest.mocked(prisma.dispute.findFirst).mockResolvedValue(null);
  await voidIt();
  expect(jest.mocked(prisma.auditEvent.create).mock.calls[0]![0].data).toMatchObject({ actionType: "void_match", clubId: "founders-club" });
});
