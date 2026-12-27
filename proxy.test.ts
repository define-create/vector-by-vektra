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
    "/p/abc", // a shared Podium (#106)
    "/api/og/podium/abc", // and its picture
    "/invite/abc", // an Invite, opened by a newcomer (#67)
    "/api/invite/abc",
    "/api/invite/abc/claim",
    "/sign-in/link", // the emailed link (#55)
    "/sign-in/guest?next=%2Fstats", // a Guest signing back in (#60)
    "/join/abc", // a Club's join link (#59)
    "/api/join",
    "/demo", // the public demo (#74)
    "/demo/leaderboards?event=Doubles%20Cup",
    "/demo/stats", // the rest of the demo (#75)
    "/demo/matchup?partner=demo-p02&opp1=demo-p03&opp2=demo-p04",
    "/api/start", // "Start tracking your games" (#83)
    "/start", // the Start screen (#96)
  ])("opens %s", async (path) => {
    expect(await sentTo(path)).toBeNull();
  });

  it.each(["/", "/command", "/enter", "/stats", "/setup", "/profile", "/api/players", "/admin"])(
    "sends %s to the Start screen (#96)",
    async (path) => {
      expect(await sentTo(path)).toBe("/start");
    },
  );
});

describe("a visitor from the demo, who is signed out (#74)", () => {
  beforeEach(() => jest.mocked(getToken).mockResolvedValue(null));

  it("isn't let into a path that only starts like the demo's", async () => {
    expect(await sentTo("/demonstration")).toBe("/start");
  });

  it.each([
    ["POST", "/api/matches"],
    ["POST", "/api/events"],
    ["DELETE", "/api/events?name=Doubles%20Cup"],
    ["POST", "/api/disputes"],
    ["POST", "/api/players"],
    ["PATCH", "/api/account"],
  ])("can't write: %s %s is refused", async (method, path) => {
    const res = await proxy(new NextRequest(`http://localhost${path}`, { method }));
    expect(new URL(res.headers.get("location")!).pathname).toBe("/start");
  });
});

it("opens the app's pages when signed in", async () => {
  jest.mocked(getToken).mockResolvedValue({ sub: "user-1", id: "user-1", role: "user" });
  for (const path of ["/stats", "/setup", "/enter"]) expect(await sentTo(path)).toBeNull();
});

it("sends someone signed in who isn't an Admin Home from Admin pages (#96)", async () => {
  jest.mocked(getToken).mockResolvedValue({ sub: "user-1", id: "user-1", role: "user" });
  expect(await sentTo("/admin")).toBe("/command");
});

it.each([
  ["an Account", { sub: "user-1", id: "user-1", role: "user" }],
  ["a Guest", { sub: "u-guest", id: "u-guest", role: "user", guest: true }],
])("sends %s that is signed in straight Home from the Start screen (#96)", async (_, token) => {
  jest.mocked(getToken).mockResolvedValue(token);
  expect(await sentTo("/start")).toBe("/command");
});

it("limits asking for sign-in codes per IP, like the other account actions (#54)", async () => {
  jest.mocked(getToken).mockResolvedValue(null);
  jest.mocked(authMutationLimiter.limit).mockResolvedValueOnce({ success: false, reset: Date.now() + 60_000 } as never);
  const res = await proxy(new NextRequest("http://localhost/api/auth/email-code", { method: "POST" }));
  expect(res.status).toBe(429);
});

it("limits starting as a Guest per IP, like joining (#83)", async () => {
  jest.mocked(getToken).mockResolvedValue(null);
  jest.mocked(authMutationLimiter.limit).mockResolvedValueOnce({ success: false, reset: Date.now() + 60_000 } as never);
  const res = await proxy(new NextRequest("http://localhost/api/start", { method: "POST" }));
  expect(res.status).toBe(429);
});

it("limits joining per IP, like the other account actions (#60)", async () => {
  jest.mocked(getToken).mockResolvedValue(null);
  jest.mocked(authMutationLimiter.limit).mockResolvedValueOnce({ success: false, reset: Date.now() + 60_000 } as never);
  const res = await proxy(new NextRequest("http://localhost/api/join", { method: "POST" }));
  expect(res.status).toBe(429);
});

it("limits opening an Invite per IP, since it can make a Guest (#67)", async () => {
  jest.mocked(getToken).mockResolvedValue(null);
  jest.mocked(authMutationLimiter.limit).mockResolvedValueOnce({ success: false, reset: Date.now() + 60_000 } as never);
  const res = await proxy(new NextRequest("http://localhost/api/invite/abc/claim", { method: "POST" }));
  expect(res.status).toBe(429);
});

it("doesn't count opening the Invite page itself", async () => {
  jest.mocked(getToken).mockResolvedValue(null);
  jest.mocked(authMutationLimiter.limit).mockClear();
  await proxy(new NextRequest("http://localhost/invite/abc"));
  expect(authMutationLimiter.limit).not.toHaveBeenCalled();
});

it.each(["/api/account/email/code", "/api/account/email"])(
  "limits a Guest adding an email per IP, like asking for a sign-in code (#63): %s",
  async (path) => {
    jest.mocked(getToken).mockResolvedValue({ sub: "u-guest", id: "u-guest", role: "user", guest: true });
    jest.mocked(authMutationLimiter.limit).mockResolvedValueOnce({ success: false, reset: Date.now() + 60_000 } as never);
    const res = await proxy(new NextRequest(`http://localhost${path}`, { method: "POST" }));
    expect(res.status).toBe(429);
  },
);

describe("an Account made by its first code sign-in (#56)", () => {
  beforeEach(() =>
    jest.mocked(getToken).mockResolvedValue({ sub: "user-1", id: "user-1", role: "user", askForName: true }),
  );

  it.each(["/command", "/stats", "/profile"])("is asked for its name before %s", async (path) => {
    expect(await sentTo(path)).toBe("/welcome");
  });

  it.each(["/welcome", "/api/account/name", "/api/players/me", "/invite/abc", "/join/abc"])(
    "still reaches %s",
    async (path) => {
      expect(await sentTo(path)).toBeNull();
    },
  );

  it("isn't asked once the name is given", async () => {
    jest.mocked(getToken).mockResolvedValue({ sub: "user-1", id: "user-1", role: "user", askForName: false });
    expect(await sentTo("/command")).toBeNull();
  });
});

describe("a Guest whose session has ended (#60)", () => {
  beforeEach(() => jest.mocked(getToken).mockResolvedValue(null));

  const withGuestCookie = (path: string) =>
    proxy(new NextRequest(`http://localhost${path}`, { headers: { cookie: "vector_guest=the-secret" } }));

  it("is signed back in silently, then returned to the page", async () => {
    const location = new URL((await withGuestCookie("/stats?tab=events")).headers.get("location")!);
    expect(location.pathname).toBe("/sign-in/guest");
    expect(location.searchParams.get("next")).toBe("/stats?tab=events");
    expect(location.toString()).not.toContain("the-secret");
  });

  it("is signed back in silently from the Start screen too, then goes Home (#96)", async () => {
    const location = new URL((await withGuestCookie("/start")).headers.get("location")!);
    expect(location.pathname).toBe("/sign-in/guest");
    expect(location.searchParams.get("next")).toBe("/command");
  });

  it("isn't sent round again once its device has forgotten it, even if the cookie stayed (#96)", async () => {
    expect((await withGuestCookie("/start?guest=ended")).headers.get("location")).toBeNull();
  });

  it("isn't redirected for API calls or public pages", async () => {
    expect((await withGuestCookie("/api/players")).headers.get("location")).not.toContain("/sign-in/guest");
    expect((await withGuestCookie("/sign-in")).headers.get("location")).toBeNull();
  });

  it("lands on the Start screen without the cookie", async () => {
    expect(await sentTo("/stats")).toBe("/start");
  });
});
