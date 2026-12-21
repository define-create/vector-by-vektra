/**
 * @jest-environment node
 *
 * POST /api/disputes/mine — opening and clearing the Disputes card (#52).
 */

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/services/my-disputes", () => ({ markDisputesSeen: jest.fn(), clearDisputes: jest.fn() }));

import { NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { clearDisputes, markDisputesSeen } from "@/lib/services/my-disputes";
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
  expect((await post({ action: "open" })).status).toBe(401);
  expect(markDisputesSeen).not.toHaveBeenCalled();
});

it("marks the card seen when it's opened", async () => {
  const before = Date.now();
  expect((await post({ action: "open" })).status).toBe(200);
  const [user, at] = jest.mocked(markDisputesSeen).mock.calls[0]!;
  expect(user).toBe("user-me");
  expect(at.getTime()).toBeGreaterThanOrEqual(before);
  expect(clearDisputes).not.toHaveBeenCalled();
});

it("clears it as it was read", async () => {
  expect((await post({ action: "clear", asOf: "2026-12-18T21:00:00.000Z" })).status).toBe(200);
  expect(clearDisputes).toHaveBeenCalledWith("user-me", new Date("2026-12-18T21:00:00.000Z"));
});

it("never clears past now", async () => {
  const before = Date.now();
  await post({ action: "clear", asOf: "2999-01-01T00:00:00.000Z" });
  const at = jest.mocked(clearDisputes).mock.calls[0]![1];
  expect(at.getTime()).toBeGreaterThanOrEqual(before);
  expect(at.getTime()).toBeLessThanOrEqual(Date.now());
});

it.each([[undefined], [{}], [{ action: "delete" }], [{ action: "clear" }], [{ action: "clear", asOf: "soon" }]])(
  "refuses %j",
  async (body) => {
    expect((await post(body)).status).toBe(400);
    expect(clearDisputes).not.toHaveBeenCalled();
    expect(markDisputesSeen).not.toHaveBeenCalled();
  },
);
