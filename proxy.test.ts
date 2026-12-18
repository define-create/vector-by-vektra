/**
 * Which pages open without signing in. Someone who can't sign in must still
 * reach the pages that fix that.
 */

import { NextRequest } from "next/server";

jest.mock("next-auth/jwt", () => ({ getToken: jest.fn() }));
jest.mock("@/lib/rate-limit", () => {
  const limiter = { limit: jest.fn().mockResolvedValue({ success: true, reset: 0 }) };
  return {
    authMutationLimiter: limiter,
    signInLimiter: limiter,
    matchEntryLimiterUser: limiter,
    matchEntryLimiterAdmin: limiter,
  };
});

import { getToken } from "next-auth/jwt";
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
