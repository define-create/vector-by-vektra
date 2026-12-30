/**
 * Starting with only a name (#83): someone who found Vector on their own
 * becomes a Guest in no Club yet; their first Match starts their Club. The
 * database is mocked. Every name is made up.
 */

import crypto from "crypto";

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/db", () => ({ prisma: {} }));

import { NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { clubRoleTable } from "@/lib/testing/club-role-table";
import { POST } from "./route";

const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

let users: Record<string, unknown>[];
let audits: Record<string, unknown>[];

const start = (body: unknown, cookie?: string) =>
  POST(
    new NextRequest("http://localhost/api/start", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => {
  jest.clearAllMocks();
  users = [];
  audits = [];
  jest.mocked(getServerSession).mockResolvedValue(null);
  Object.assign(prisma, {
    clubRole: clubRoleTable([]),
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

it("makes a Guest with a name, its Player, and no Club yet", async () => {
  const res = await start({ name: "  Sam   Rivera " });

  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ status: "guest" });
  const { data } = (prisma.user.create as jest.Mock).mock.calls[0][0];
  expect(data).toMatchObject({
    displayName: "Sam Rivera",
    guestSince: expect.any(Date),
    openClubId: null,
    player: { create: { displayName: "Sam Rivera", claimed: true } },
  });
  expect(data.player.create.clubMemberships).toBeUndefined();
  expect(data.email).toMatch(/@guest\.invalid$/);
});

it("keeps the device secret only in an http-only cookie", async () => {
  const res = await start({ name: "Sam" });

  const cookie = res.headers.get("set-cookie")!;
  expect(cookie).toMatch(/^vector_guest=[A-Za-z0-9_-]{40,};/);
  expect(cookie).toMatch(/HttpOnly/i);
  const secret = cookie.split(";")[0].split("=")[1];
  expect((prisma.user.create as jest.Mock).mock.calls[0][0].data.deviceSecretHash).toBe(sha256(secret));
  expect(await res.text()).not.toContain(secret);
});

it("records that a Guest started, in no Club", async () => {
  await start({ name: "Sam" });
  expect(audits).toEqual([
    expect.objectContaining({
      entityType: "Player",
      entityId: "p-guest-1",
      clubId: null,
      metadata: expect.objectContaining({ type: "guest_started" }),
    }),
  ]);
});

it("asks for a name", async () => {
  const res = await start({ name: "   " });
  expect(res.status).toBe(400);
  expect((await res.json()).error).toBe("Enter a nickname, up to 50 characters.");
  expect(prisma.user.create).not.toHaveBeenCalled();
});

it("makes no second Guest on a phone whose Guest still works", async () => {
  const res = await start({ name: "Sam" }, "vector_guest=live-guest-secret");
  expect(res.status).toBe(409);
  expect(prisma.user.create).not.toHaveBeenCalled();
});

it("makes no Guest for someone already signed in", async () => {
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: "u-riley", role: "user" } } as never);
  const res = await start({ name: "Riley" });
  expect(res.status).toBe(409);
  expect(prisma.user.create).not.toHaveBeenCalled();
});
