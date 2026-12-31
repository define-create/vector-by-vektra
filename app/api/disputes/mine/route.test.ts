/**
 * @jest-environment node
 *
 * POST /api/disputes/mine: Home's settled-Dispute notices were seen (#141).
 */

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/services/dispute-notices", () => ({ markDisputesSeen: jest.fn() }));

import { NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { markDisputesSeen } from "@/lib/services/dispute-notices";
import { POST } from "./route";

const post = (body?: unknown) =>
  POST(
    new NextRequest("http://localhost/api/disputes/mine", {
      method: "POST",
      ...(body !== undefined && { body: JSON.stringify(body) }),
    }),
  );

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: "user-me", role: "user" } } as never);
});

it("is only for someone signed in", async () => {
  jest.mocked(getServerSession).mockResolvedValue(null as never);
  expect((await post({ action: "seen", asOf: "2026-12-18T21:00:00.000Z" })).status).toBe(401);
  expect(markDisputesSeen).not.toHaveBeenCalled();
});

it("marks what was settled by the time Home read its notices as seen", async () => {
  expect((await post({ action: "seen", asOf: "2026-12-18T21:00:00.000Z" })).status).toBe(200);
  expect(markDisputesSeen).toHaveBeenCalledWith("user-me", new Date("2026-12-18T21:00:00.000Z"));
});

it("never marks past now", async () => {
  const before = Date.now();
  await post({ action: "seen", asOf: "2999-01-01T00:00:00.000Z" });
  const at = jest.mocked(markDisputesSeen).mock.calls[0]![1];
  expect(at.getTime()).toBeGreaterThanOrEqual(before);
  expect(at.getTime()).toBeLessThanOrEqual(Date.now());
});

it.each([[undefined], [{}], [{ action: "open" }], [{ action: "clear", asOf: "2026-12-18T21:00:00.000Z" }], [{ action: "seen" }], [{ action: "seen", asOf: "soon" }]])(
  "refuses %j",
  async (body) => {
    expect((await post(body)).status).toBe(400);
    expect(markDisputesSeen).not.toHaveBeenCalled();
  },
);
