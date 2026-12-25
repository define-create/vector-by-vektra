/**
 * @jest-environment node
 *
 * POST /api/disputes/[id]/accept — the Recorder accepts a Dispute (#49). What
 * accepting does is tested with the Admin's route (#48), which shares it.
 */

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/db", () => ({ prisma: { dispute: { findUnique: jest.fn() } } }));
jest.mock("@/lib/services/settle-dispute", () => ({ acceptDispute: jest.fn(), rejectDispute: jest.fn() }));

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { clubRoleTable, withAccountReads } from "@/lib/testing/club-role-table";
import { acceptDispute, rejectDispute } from "@/lib/services/settle-dispute";
import { POST as settleAsAdmin } from "@/app/api/admin/disputes/[id]/settle/route";
import { at } from "@/app/api/matches/test-fixtures";
import { POST } from "./route";

const RECORDER = "user-gray";
const params = { params: Promise.resolve({ id: "d1" }) };
const request = (body?: unknown) =>
  new NextRequest("http://localhost/api/disputes/d1/accept", {
    method: "POST",
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
const accept = (body?: unknown) => POST(request(body), params);

const signedIn = (id: string | null, role = "user") =>
  jest.mocked(getServerSession).mockResolvedValue((id && { user: { id, role } }) as never);

async function expectRefused(res: Response, status: number, error: string) {
  expect(res.status).toBe(status);
  expect((await res.json()).error).toBe(error);
  expect(acceptDispute).not.toHaveBeenCalled();
}

beforeEach(() => {
  jest.resetAllMocks();
  at("2026-12-19T04:59:59.000Z"); // the last second of Dec 18 in New York
  // The Recorder holds no Club role (#77), so the Admin's settle route refuses them.
  Object.assign(prisma, { clubRole: clubRoleTable([]), user: withAccountReads(prisma.user) });
  signedIn(RECORDER);
  jest.mocked(prisma.dispute.findUnique).mockResolvedValue({
    match: { enteredByUserId: RECORDER, createdAt: new Date("2026-12-18T18:00:00Z") },
  } as never);
  jest.mocked(acceptDispute).mockImplementation(async () => NextResponse.json({ ok: true, outcome: "accepted" }));
});
afterEach(() => jest.useRealTimers());

it("accepts the proposal as it stands, with the Recorder as the one who settled it", async () => {
  const res = await accept({ action: "accept" });
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ ok: true, outcome: "accepted" });
  expect(acceptDispute).toHaveBeenCalledTimes(1);
  expect(acceptDispute).toHaveBeenCalledWith("d1", RECORDER, { keep: false });
});

it("works without a body, and passes on keep", async () => {
  await accept();
  await accept({ keep: true });
  expect(acceptDispute).toHaveBeenLastCalledWith("d1", RECORDER, { keep: true });
  expect(acceptDispute).toHaveBeenCalledTimes(2);
});

it("stops at midnight, club time, on the day the Match was recorded", async () => {
  at("2026-12-19T05:00:00.000Z");
  await expectRefused(await accept(), 403, "window_closed");
});

it.each(["user-who-raised-it", "user-partner"])("refuses another Player (%s)", async (user) => {
  signedIn(user);
  await expectRefused(await accept(), 403, "not_recorder");
});

it("needs a signed-in Account", async () => {
  signedIn(null);
  expect((await accept()).status).toBe(401);
  expect(acceptDispute).not.toHaveBeenCalled();
});

it("refuses a Dispute that doesn't exist", async () => {
  jest.mocked(prisma.dispute.findUnique).mockResolvedValue(null);
  await expectRefused(await accept(), 404, "not_found");
});

it("doesn't let the Recorder adjust or reject", async () => {
  const result = { team1: [{ playerId: "p1" }, { playerId: "p2" }], team2: [{ playerId: "p3" }, { playerId: "p4" }], score: { team1: 1, team2: 11 } };
  await expectRefused(await accept({ action: "accept", result }), 400, "invalid_request");

  for (const body of [{ action: "reject" }, { action: "accept", result }]) {
    expect((await settleAsAdmin(request(body), params)).status).toBe(403);
  }
  expect(acceptDispute).not.toHaveBeenCalled();
  expect(rejectDispute).not.toHaveBeenCalled();
});

it("says so when it fails", async () => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  jest.mocked(acceptDispute).mockRejectedValue(new Error("down"));
  const res = await accept();
  expect(res.status).toBe(500);
  expect((await res.json()).message).toEqual(expect.any(String));
});
