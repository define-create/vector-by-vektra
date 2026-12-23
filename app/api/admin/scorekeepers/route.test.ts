/**
 * The Scorekeeper permission (#40): only Admins give and remove it, and both
 * are audited. The Accounts are in memory. Every name is made up.
 */

import { NextRequest } from "next/server";

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/db", () => ({ prisma: {} }));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { DELETE, GET, POST } from "./route";

const NOW = new Date("2026-12-18T17:00:00.000Z");
const EARLIER = new Date("2026-12-01T17:00:00.000Z");

interface Account {
  id: string;
  displayName: string;
  handle: string;
  role: "user" | "admin";
  guestSince: Date | null;
  scorekeeperSince: Date | null;
  scorekeeperGrantedByUserId: string | null;
}

let accounts: Account[];
let audited: object[];
/** Club roles (#58): the permission is kept in step in the Founders Club. */
let clubRoles: { clubId: string; userId: string; role: string; grantedByUserId: string | null; since: Date }[];
const groupBy = jest.fn();

const account = (id: string, displayName: string, more: Partial<Account> = {}): Account => ({
  id,
  displayName,
  handle: displayName.toLowerCase(),
  role: "user",
  guestSince: null,
  scorekeeperSince: null,
  scorekeeperGrantedByUserId: null,
  ...more,
});
const find = (id: string) => accounts.find((a) => a.id === id);

function signIn(role: "user" | "admin" | null) {
  jest.mocked(getServerSession).mockResolvedValue(role && ({ user: { id: "u-alex", role } } as never));
}

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  signIn("admin");
  accounts = [
    account("u-alex", "Alex", { role: "admin" }),
    account("u-casey", "Casey", { scorekeeperSince: EARLIER, scorekeeperGrantedByUserId: "u-alex" }),
    account("u-drew", "Drew"),
    account("u-sam", "Sam", { guestSince: EARLIER }),
  ];
  audited = [];
  clubRoles = [
    { clubId: "founders-club", userId: "u-casey", role: "scorekeeper", grantedByUserId: "u-alex", since: EARLIER },
  ];
  groupBy.mockReset().mockResolvedValue([{ enteredByUserId: "u-casey", _count: { id: 12 } }]);

  Object.assign(prisma, {
    user: {
      findUnique: jest.fn(async ({ where }) => find(where.id) ?? null),
      findMany: jest.fn(async () =>
        accounts
          .filter((a) => a.scorekeeperSince)
          .map((a) => ({ ...a, scorekeeperGrantedBy: find(a.scorekeeperGrantedByUserId ?? "") ?? null })),
      ),
      updateMany: jest.fn(async ({ where, data }) => {
        const row = find(where.id);
        const wantsNull = where.scorekeeperSince === null;
        if (!row || (row.scorekeeperSince === null) !== wantsNull) return { count: 0 };
        Object.assign(row, data);
        return { count: 1 };
      }),
    },
    match: { groupBy },
    clubRole: {
      upsert: jest.fn(async ({ where, create }) => {
        const k = where.clubId_userId_role;
        if (!clubRoles.some((r) => r.clubId === k.clubId && r.userId === k.userId && r.role === k.role)) {
          clubRoles.push(create);
        }
      }),
      deleteMany: jest.fn(async ({ where }) => {
        clubRoles = clubRoles.filter((r) => !(r.clubId === where.clubId && r.userId === where.userId && r.role === where.role));
      }),
    },
    auditEvent: { create: jest.fn(async ({ data }) => audited.push(data)) },
    $transaction: jest.fn((fn: (tx: unknown) => unknown) => fn(prisma)),
  });
});
afterEach(() => jest.useRealTimers());

const URL = "http://localhost/api/admin/scorekeepers";
const give = (body: unknown) => POST(new NextRequest(URL, { method: "POST", body: JSON.stringify(body) }));
const remove = (userId: string) => DELETE(new NextRequest(`${URL}?userId=${userId}`, { method: "DELETE" }));
const namesIn = async (res: Response) =>
  (await res.json()).scorekeepers.map((s: { displayName: string }) => s.displayName);

it.each([null, "user"] as const)("refuses everything to %s", async (role) => {
  signIn(role);
  for (const res of [await GET(), await give({ userId: "u-drew" }), await remove("u-casey")]) {
    expect(res.status).toBe(403);
  }
  expect(find("u-drew")!.scorekeeperSince).toBeNull();
  expect(find("u-casey")!.scorekeeperSince).toEqual(EARLIER);
  expect(audited).toEqual([]);
});

it("lists Scorekeepers with who added them, and their Matches of the last 30 days without Void ones", async () => {
  expect((await (await GET()).json()).scorekeepers).toEqual([
    { id: "u-casey", displayName: "Casey", handle: "casey", since: EARLIER.toISOString(), grantedBy: "Alex", recentMatches: 12 },
  ]);
  expect(groupBy.mock.calls[0][0].where).toEqual({
    enteredByUserId: { in: ["u-casey"] },
    voidedAt: null,
    matchDate: { gte: new Date("2026-11-18T17:00:00.000Z") },
  });
});

it("gives the permission, with who and when, and audits it", async () => {
  expect(await namesIn(await give({ userId: "u-drew" }))).toEqual(["Casey", "Drew"]);
  expect(find("u-drew")).toMatchObject({ scorekeeperSince: NOW, scorekeeperGrantedByUserId: "u-alex" });
  expect(audited).toEqual([
    {
      entityType: "Account",
      entityId: "u-drew",
      actionType: "grant_scorekeeper",
      adminUserId: "u-alex",
      metadata: { handle: "drew" },
    },
  ]);
});

it("removes it, clearing who and when, and audits it", async () => {
  expect(await namesIn(await remove("u-casey"))).toEqual([]);
  expect(find("u-casey")).toMatchObject({ scorekeeperSince: null, scorekeeperGrantedByUserId: null });
  expect(audited).toEqual([expect.objectContaining({ entityId: "u-casey", actionType: "remove_scorekeeper" })]);
});

it("changes and audits nothing the second time", async () => {
  expect((await give({ userId: "u-casey" })).status).toBe(200);
  expect((await remove("u-drew")).status).toBe(200);
  expect(find("u-casey")!.scorekeeperSince).toEqual(EARLIER);
  expect(audited).toEqual([]);
});

it.each([
  ["an Account that doesn't exist", { userId: "nobody" }, 404],
  ["an Admin, who can already", { userId: "u-alex" }, 409],
  ["a Guest (#60)", { userId: "u-sam" }, 409],
  ["no Account", {}, 400],
  ["a broken body", null, 400],
])("refuses %s", async (_what, body, status) => {
  expect((await give(body)).status).toBe(status);
  expect(audited).toEqual([]);
  expect(clubRoles).toHaveLength(1);
});

describe("in the Founders Club (#58)", () => {
  it("giving the permission gives the Club's Scorekeeper role too, with who and when", async () => {
    await give({ userId: "u-drew" });
    expect(clubRoles).toContainEqual({
      clubId: "founders-club",
      userId: "u-drew",
      role: "scorekeeper",
      grantedByUserId: "u-alex",
      since: NOW,
    });
  });

  it("removing the permission removes the Club's role too", async () => {
    await remove("u-casey");
    expect(clubRoles).toEqual([]);
  });

  it("leaves Club roles alone when nothing changes", async () => {
    await give({ userId: "u-casey" });
    expect(clubRoles).toHaveLength(1);
    expect(clubRoles[0].since).toEqual(EARLIER);
  });
});
