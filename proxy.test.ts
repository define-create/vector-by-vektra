/**
 * Which pages open without signing in. Someone who can't sign in must still
 * reach the pages that fix that.
 */

import { NextRequest } from "next/server";

jest.mock("next-auth/jwt", () => ({ getToken: jest.fn() }));
jest.mock("@/lib/rate-limit", () => ({
  authMutationLimiter: { limit: jest.fn().mockResolvedValue({ success: true, reset: 0 }) },
  signInLimiter: { limit: jest.fn().mockResolvedValue({ success: true, reset: 0 }) },
}));

import { getToken } from "next-auth/jwt";
import { authMutationLimiter } from "@/lib/rate-limit";
import { proxy } from "./proxy";

/** Where a visitor is sent, or null when the page opens. */
async function sentTo(path: string): Promise<string | null> {
  const location = (await proxy(new NextRequest(`http://localhost${path}`))).headers.get("location");
  return location && new URL(location).pathname;
}

describe("signed out", () => {
  beforeEach(() => jest.mocked(getToken).mockResolvedValue(null));

  it.each([
    "/sign-in",
    "/register",
    "/forgot-password",
    "/reset-password?token=abc",
    "/resend-verification",
    "/api/auth/verify-email?token=abc",
    "/s/abc",
    "/api/share/abc",
    "/api/og/matchup?p1=A",
    "/invite/abc",
    "/api/invite/abc",
  ])("opens %s", async (path) => {
    expect(await sentTo(path)).toBeNull();
  });

  it.each(["/", "/command", "/enter", "/stats", "/setup", "/profile", "/api/players", "/admin"])(
    "sends %s to sign-in",
    async (path) => {
      expect(await sentTo(path)).toBe("/sign-in");
    },
  );
});

it("opens the app's pages when signed in", async () => {
  jest.mocked(getToken).mockResolvedValue({ sub: "user-1", id: "user-1", role: "user" });
  for (const path of ["/stats", "/setup", "/enter"]) expect(await sentTo(path)).toBeNull();
});

it("limits asking for sign-in codes per IP, like the other account actions (#54)", async () => {
  jest.mocked(getToken).mockResolvedValue(null);
  jest.mocked(authMutationLimiter.limit).mockResolvedValueOnce({ success: false, reset: Date.now() + 60_000 } as never);
  const res = await proxy(new NextRequest("http://localhost/api/auth/email-code", { method: "POST" }));
  expect(res.status).toBe(429);
});
