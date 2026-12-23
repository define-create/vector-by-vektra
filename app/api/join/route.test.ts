/**
 * Joining a Club with its link (#59, #60). A signed-in visitor becomes a
 * Member once; a signed-out visitor types a name and becomes a Guest. The
 * database is mocked. Every name is made up.
 */

import crypto from "crypto";

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("next/cache", () => ({ revalidateTag: jest.fn() }));
jest.mock("@/lib/db", () => ({ prisma: {} }));

import { NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { POST } from "./route";

const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

const LIVE_TOKEN = "live-token-123";
const CLUB = { id: "founders-club", name: "Founders Club", joinTokenHash: sha256(LIVE_TOKEN), closedAt: null as Date | null };

let members: { clubId: string; playerId: string; leftAt: Date | null }[];
let users: Record<string, unknown>[];
let audits: Record<string, unknown>[];

function signIn(userId: string | null) {
  jest.mocked(getServerSession).mockResolvedValue(userId && ({ user: { id: userId, role: "user" } } as never));
}

const join = (body: unknown, cookie?: string) =>
  POST(
    new NextRequest("http://localhost/api/join", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => {
  jest.clearAllMocks();
  members = [];
  users = [];
  audits = [];
  CLUB.closedAt = null;
  signIn(null);
  Object.assign(prisma, {
    club: {
      findUnique: jest.fn(async ({ where }) => (where.joinTokenHash === CLUB.joinTokenHash ? CLUB : null)),
    },
    player: {
      findFirst: jest.fn(async ({ where }) => (where.userId === "u-riley" ? { id: "p-riley" } : null)),
    },
    clubMember: {
      findUnique: jest.fn(async ({ where }) => {
        const { clubId, playerId } = where.clubId_playerId;
        return members.find((m) => m.clubId === clubId && m.playerId === playerId) ?? null;
      }),
      upsert: jest.fn(async ({ where, create, update }) => {
        const { clubId, playerId } = where.clubId_playerId;
        const found = members.find((m) => m.clubId === clubId && m.playerId === playerId);
        if (found) Object.assign(found, update);
        else members.push({ leftAt: null, ...create });
      }),
    },
    user: {
      findUnique: jest.fn(async ({ where }) => users.find((u) => u.handle === where.handle) ?? null),
      findFirst: jest.fn(async ({ where }) =>
        where.deviceSecretHash === sha256("live-guest-secret") ? { id: "u-old-guest", guestSince: new Date() } : null,
      ),
      create: jest.fn(async ({ data }) => {
        const row = { id: `u-guest-${users.length + 1}`, ...data, player: { id: `p-guest-${users.length + 1}` } };
        users.push(row);
        return row;
      }),
    },
    auditEvent: { create: jest.fn(async ({ data }) => audits.push(data)) },
  });
});

describe("a signed-in visitor", () => {
  beforeEach(() => signIn("u-riley"));

  it("becomes a Member of the Club", async () => {
    const res = await join({ token: LIVE_TOKEN });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "joined", clubName: "Founders Club" });
    expect(members).toEqual([{ clubId: "founders-club", playerId: "p-riley", leftAt: null }]);
  });

  it("becomes a Member only once", async () => {
    await join({ token: LIVE_TOKEN });
    const again = await join({ token: LIVE_TOKEN });
    expect(await again.json()).toEqual({ status: "already_member", clubName: "Founders Club" });
    expect(members).toHaveLength(1);
  });

  it("comes back after leaving", async () => {
    members.push({ clubId: "founders-club", playerId: "p-riley", leftAt: new Date("2026-12-01") });
    expect(await (await join({ token: LIVE_TOKEN })).json()).toMatchObject({ status: "joined" });
    expect(members[0].leftAt).toBeNull();
  });

  it("is sent Home to find their name when the Account has no Player yet", async () => {
    signIn("u-no-player");
    expect(await (await join({ token: LIVE_TOKEN })).json()).toMatchObject({ status: "no_player" });
    expect(members).toEqual([]);
  });

  it("makes no Guest, even with a name", async () => {
    await join({ token: LIVE_TOKEN, name: "Riley" });
    expect(prisma.user.create).not.toHaveBeenCalled();
  });
});

describe("a signed-out visitor (#60)", () => {
  it("joins with a name as a Guest: an Account, its Player, and a membership in this Club", async () => {
    const res = await join({ token: LIVE_TOKEN, name: "  Sam   Rivera " });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "guest", clubName: "Founders Club" });

    const { data } = (prisma.user.create as jest.Mock).mock.calls[0][0];
    expect(data).toMatchObject({
      displayName: "Sam Rivera",
      handle: "samrivera",
      guestSince: expect.any(Date),
      player: {
        create: {
          displayName: "Sam Rivera",
          claimed: true,
          clubMemberships: { create: { clubId: "founders-club" } },
        },
      },
    });
    expect(data.email).toMatch(/^guest-[0-9a-f]+@guest\.invalid$/);
    expect(data.passwordHash).not.toMatch(/^\$2/);
  });

  it("keeps the device secret only in an http-only cookie, and only its hash in the database", async () => {
    const res = await join({ token: LIVE_TOKEN, name: "Sam" });

    const cookie = res.headers.get("set-cookie")!;
    expect(cookie).toMatch(/^vector_guest=[A-Za-z0-9_-]{40,};/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Max-Age=34560000/);
    const secret = cookie.split(";")[0].split("=")[1];

    const { data } = (prisma.user.create as jest.Mock).mock.calls[0][0];
    expect(data.deviceSecretHash).toBe(sha256(secret));
    expect(JSON.stringify(data)).not.toContain(secret);
    const answer = await res.text();
    expect(answer).not.toContain(secret);
    expect(answer).not.toContain("guest.invalid");
  });

  it("records who joined, without the placeholder email", async () => {
    await join({ token: LIVE_TOKEN, name: "Sam" });
    expect(audits).toEqual([
      expect.objectContaining({ entityType: "Player", entityId: "p-guest-1", actionType: "claim_profile" }),
    ]);
    expect(JSON.stringify(audits)).not.toContain("guest.invalid");
  });

  it("won't make a second Guest over this device's Guest that still works", async () => {
    const res = await join({ token: LIVE_TOKEN, name: "Sam" }, "vector_guest=live-guest-secret");
    expect(res.status).toBe(409);
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it("replaces a Guest cookie that no longer works", async () => {
    const res = await join({ token: LIVE_TOKEN, name: "Sam" }, "vector_guest=a-dead-secret");
    expect(res.status).toBe(200);
    expect(prisma.user.create).toHaveBeenCalled();
  });

  it.each([{}, { name: "" }, { name: "   " }, { name: "x".repeat(51) }])("asks for a name first: %p", async (extra) => {
    const res = await join({ token: LIVE_TOKEN, ...extra });
    expect(res.status).toBe(400);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });
});

describe("a link that doesn't work", () => {
  it.each([
    ["replaced or unknown", "an-old-token"],
    ["missing", ""],
  ])("is refused when %s, and nothing is made", async (_why, token) => {
    signIn(null);
    const res = await join({ token, name: "Sam" });
    expect(res.status).toBe(410);
    expect(await res.json()).toEqual({ error: "This link no longer works. Ask a member for the current one." });
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.clubMember.upsert).not.toHaveBeenCalled();
  });

  it("is refused for a closed Club", async () => {
    CLUB.closedAt = new Date("2026-12-01");
    signIn("u-riley");
    expect((await join({ token: LIVE_TOKEN })).status).toBe(410);
  });
});
