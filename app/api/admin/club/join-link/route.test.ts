/**
 * The Club's join link (#59): only Admins see or replace it, only its hash is
 * stored, and replacing it stops the old link at once. The Club is in memory.
 */

import crypto from "crypto";

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/db", () => ({ prisma: {} }));

import { NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { clubRoleTable, withAccountReads, type HeldRole } from "@/lib/testing/club-role-table";
import { GET, POST } from "./route";
import { POST as SHARED } from "./shared/route";
import { POST as JOIN } from "@/app/api/join/route";

const NOW = new Date("2026-12-23T18:00:00Z");

interface ClubRow {
  id: string;
  name: string;
  joinTokenHash: string | null;
  joinTokenReplacedAt: Date | null;
  joinLinkSharedAt: Date | null;
  closedAt: Date | null;
}
let club: ClubRow;

const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

/** Alex signs in, holding the Founders Club's Admin role (#77) or not. */
function signIn(role: "admin" | "user" | null) {
  jest.mocked(getServerSession).mockResolvedValue(role && ({ user: { id: "u-alex", role } } as never));
  roles.splice(0, roles.length, ...(role === "admin" ? [{ userId: "u-alex", role: "admin" as const }] : []));
}
const roles: HeldRole[] = [];

const tokenOf = (url: string) => new URL(url).pathname.split("/").pop()!;

async function linkNow(): Promise<string> {
  const res = await GET();
  expect(res.status).toBe(200);
  return (await res.json()).url;
}

async function join(token: string) {
  return JOIN(
    new NextRequest("http://localhost/api/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    }),
  );
}

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  process.env.NEXTAUTH_SECRET = "a-test-secret";
  signIn("admin");
  club = { id: "founders-club", name: "Founders Club", joinTokenHash: null, joinTokenReplacedAt: null, joinLinkSharedAt: null, closedAt: null };
  Object.assign(prisma, {
    clubRole: clubRoleTable(roles),
    // Joining opens the Club joined (#78).
    user: { ...withAccountReads(prisma.user), update: jest.fn() },
    club: {
      findUnique: jest.fn(async ({ where }) => {
        if (where.id && where.id === club.id) return club;
        if (where.joinTokenHash && where.joinTokenHash === club.joinTokenHash) return club;
        return null;
      }),
      update: jest.fn(async ({ data }) => Object.assign(club, data)),
      updateMany: jest.fn(async ({ where, data }) => {
        if (
          where.id !== club.id ||
          ("joinTokenReplacedAt" in where && where.joinTokenReplacedAt !== club.joinTokenReplacedAt) ||
          ("joinLinkSharedAt" in where && where.joinLinkSharedAt !== club.joinLinkSharedAt)
        ) {
          return { count: 0 };
        }
        Object.assign(club, data);
        return { count: 1 };
      }),
    },
    player: { findFirst: jest.fn(async () => ({ id: "p-alex" })) },
    clubMember: {
      findUnique: jest.fn(async () => ({ leftAt: null })),
      upsert: jest.fn(),
    },
  });
});

afterEach(() => jest.useRealTimers());

it("shows Admins the Club's name and its join link", async () => {
  const res = await GET();
  const body = await res.json();

  expect(body.clubName).toBe("Founders Club");
  expect(body.url).toMatch(/^http:\/\/localhost:3000\/join\/[A-Za-z0-9_-]{20,}$/);
});

it("shows the same link every time, until it's replaced", async () => {
  const first = await linkNow();
  jest.setSystemTime(new Date(NOW.getTime() + 60_000));
  expect(await linkNow()).toBe(first);
});

it("shows two Admins opening it at once the same, working link", async () => {
  // Both read the Club before either writes, a second apart.
  const realFind = jest.mocked(prisma.club.findUnique).getMockImplementation()!;
  let reads = 0;
  let firstRead: () => void = () => {};
  let bothRead: () => void = () => {};
  const firstHasRead = new Promise<void>((r) => (firstRead = r));
  const bothHaveRead = new Promise<void>((r) => (bothRead = r));
  jest.mocked(prisma.club.findUnique).mockImplementation((async (args: never) => {
    const snapshot = { ...(await realFind(args))! };
    reads++;
    if (reads === 1) firstRead();
    if (reads === 2) bothRead();
    if (reads <= 2) await bothHaveRead;
    return snapshot;
  }) as never);

  const a = GET();
  await firstHasRead;
  jest.setSystemTime(new Date(NOW.getTime() + 1000));
  const b = GET();
  const [first, second] = [(await (await a).json()).url, (await (await b).json()).url];

  expect(first).toBe(second);
  expect(club.joinTokenHash).toBe(sha256(tokenOf(first)));
});

it("stores only a hash of the token", async () => {
  const token = tokenOf(await linkNow());
  expect(JSON.stringify(club)).not.toContain(token);
  expect(club.joinTokenHash).toBe(sha256(token));
});

it("replaces the link: the old one stops working at once, the new one works", async () => {
  const old = tokenOf(await linkNow());
  expect((await join(old)).status).toBe(200);

  jest.setSystemTime(new Date(NOW.getTime() + 60_000));
  const res = await POST();
  const fresh = tokenOf((await res.json()).url);

  expect(fresh).not.toBe(old);
  expect(await linkNow()).toContain(fresh);
  expect((await join(old)).status).toBe(410);
  expect((await join(fresh)).status).toBe(200);
});

it.each([["a Member", "user" as const], ["nobody", null]])("refuses %s who isn't an Admin", async (_who, role) => {
  signIn(role);
  expect((await GET()).status).toBe(403);
  expect((await POST()).status).toBe(403);
  expect(prisma.club.update).not.toHaveBeenCalled();
});

describe("the first share (#84)", () => {
  it("says the link was never shared until it's copied or shared", async () => {
    expect(await (await GET()).json()).toMatchObject({ clubName: "Founders Club", shared: false });

    const first = await SHARED();
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ first: true });
    expect(club.joinLinkSharedAt).toEqual(NOW);
    expect(await (await GET()).json()).toMatchObject({ shared: true });
  });

  it("keeps the first time: sharing again isn't the first", async () => {
    await SHARED();
    jest.setSystemTime(new Date("2026-12-24T18:00:00Z"));
    expect(await (await SHARED()).json()).toEqual({ first: false });
    expect(club.joinLinkSharedAt).toEqual(NOW);
  });

  it("is for Admins only", async () => {
    signIn("user");
    expect((await SHARED()).status).toBe(403);
    expect(club.joinLinkSharedAt).toBeNull();
  });
});
