/**
 * Club roles (#77): Admin and Scorekeeper belong to a Club. An Admin of the
 * Club gives and removes both, in that Club only: the open Club (#78), where
 * the Vector Team acts as an Admin too. The Club always keeps an Admin, Guests can't hold
 * either role, and the account-wide columns are written in step but never
 * read. The data is in memory. Every name is made up.
 */

import { NextRequest } from "next/server";

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/db", () => ({ prisma: {} }));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { fakePrisma } from "@/lib/testing/fake-prisma";
import { DELETE, GET, POST } from "./route";

const FOUNDERS = "founders-club";
const OTHER_CLUB = "club-riverside";
const NOW = new Date("2026-12-24T17:00:00.000Z");
const EARLIER = new Date("2026-12-01T17:00:00.000Z");

const fake = fakePrisma();

function account(id: string, displayName: string, more: Record<string, unknown> = {}) {
  fake.db.user.push({ id, displayName, handle: displayName.toLowerCase(), email: `${displayName.toLowerCase()}@example.com`, role: "user", scorekeeperSince: null, scorekeeperGrantedByUserId: null, guestSince: null, ...more });
}

function role(userId: string, kind: "admin" | "scorekeeper", clubId = FOUNDERS, grantedByUserId: string | null = null) {
  fake.db.clubRole.push({ id: `${clubId}-${userId}-${kind}`, clubId, userId, role: kind, grantedByUserId, since: EARLIER });
}

function signIn(userId: string | null) {
  jest.mocked(getServerSession).mockResolvedValue(userId && ({ user: { id: userId, role: "user" } } as never));
}

const get = () => GET();
const give = (userId: string, kind: string) =>
  POST(new NextRequest("http://localhost/api/admin/roles", { method: "POST", body: JSON.stringify({ userId, role: kind }) }));
const remove = (userId: string, kind: string) =>
  DELETE(new NextRequest(`http://localhost/api/admin/roles?${new URLSearchParams({ userId, role: kind })}`, { method: "DELETE" }));

const rolesOf = (userId: string) =>
  fake.db.clubRole.filter((r) => r.userId === userId).map((r) => `${r.clubId}:${r.role}`).sort();
const userRow = (id: string) => fake.db.user.find((u) => u.id === id)!;
const audits = () => fake.db.auditEvent.map((a) => ({ actionType: a.actionType, entityId: a.entityId, adminUserId: a.adminUserId, metadata: a.metadata }));

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  Object.assign(prisma, fake.reset());
  fake.db.club.push({ id: FOUNDERS, name: "Founders Club" }, { id: OTHER_CLUB, name: "Riverside" });
  account("u-alex", "Alex", { role: "admin" });
  account("u-casey", "Casey", { scorekeeperSince: EARLIER, scorekeeperGrantedByUserId: "u-alex" });
  account("u-drew", "Drew");
  account("u-sam", "Sam", { guestSince: EARLIER });
  role("u-alex", "admin");
  role("u-casey", "scorekeeper", FOUNDERS, "u-alex");
  signIn("u-alex");
});

afterEach(() => jest.useRealTimers());

describe("who may manage roles", () => {
  it("lists the Club's Admins and Scorekeepers for one of its Admins", async () => {
    fake.db.match.push(
      { id: "m1", clubId: FOUNDERS, enteredByUserId: "u-casey", voidedAt: null, matchDate: new Date("2026-12-20T17:00:00.000Z") },
      { id: "m2", clubId: FOUNDERS, enteredByUserId: "u-casey", voidedAt: NOW, matchDate: new Date("2026-12-20T17:00:00.000Z") },
    );

    const res = await get();

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.admins).toEqual([expect.objectContaining({ id: "u-alex", displayName: "Alex", handle: "alex" })]);
    expect(body.scorekeepers).toEqual([
      expect.objectContaining({ id: "u-casey", displayName: "Casey", grantedBy: "Alex", recentMatches: 1, since: EARLIER.toISOString() }),
    ]);
  });

  it("refuses an Admin of another Club, with the Founders Club open", async () => {
    account("u-reese", "Reese");
    role("u-reese", "admin", OTHER_CLUB);
    // A Member of the Founders Club too, so that's the Club open.
    fake.db.player.push({ id: "p-reese", userId: "u-reese", deletedAt: null });
    fake.db.clubMember.push({ id: "cm-reese", clubId: FOUNDERS, playerId: "p-reese", leftAt: null });
    signIn("u-reese");

    expect((await get()).status).toBe(403);
    expect((await give("u-drew", "scorekeeper")).status).toBe(403);
    expect(rolesOf("u-drew")).toEqual([]);
  });

  it("refuses a Scorekeeper, and anyone signed out", async () => {
    signIn("u-casey");
    expect((await get()).status).toBe(403);
    signIn(null);
    expect((await get()).status).toBe(403);
  });

  it("doesn't read the account-wide role: an Account marked admin there but holding no Club role is refused", async () => {
    account("u-old", "Old", { role: "admin" });
    signIn("u-old");

    expect((await get()).status).toBe(403);
  });
});

describe("giving a role", () => {
  it("makes an Account an Admin of the Club, even one with no Player there, writes the column in step and audits it", async () => {
    // Drew has no Player and isn't a Member: someone who runs the venue and doesn't play.
    const res = await give("u-drew", "admin");

    expect(res.status).toBe(200);
    expect((await res.json()).admins.map((a: { id: string }) => a.id)).toEqual(["u-alex", "u-drew"]);
    expect(rolesOf("u-drew")).toEqual(["founders-club:admin"]);
    expect(fake.db.clubRole.find((r) => r.userId === "u-drew")).toMatchObject({ grantedByUserId: "u-alex", since: NOW });
    expect(userRow("u-drew").role).toBe("admin");
    expect(audits()).toEqual([
      { actionType: "grant_admin", entityId: "u-drew", adminUserId: "u-alex", metadata: { handle: "drew", clubId: FOUNDERS } },
    ]);
  });

  it("makes an Account a Scorekeeper of the Club, with the column in step", async () => {
    const res = await give("u-drew", "scorekeeper");

    expect(res.status).toBe(200);
    expect(rolesOf("u-drew")).toEqual(["founders-club:scorekeeper"]);
    expect(userRow("u-drew")).toMatchObject({ scorekeeperSince: NOW, scorekeeperGrantedByUserId: "u-alex" });
    expect(audits()[0]).toMatchObject({ actionType: "grant_scorekeeper", entityId: "u-drew" });
  });

  it("moves a Scorekeeper made Admin out of the Scorekeepers, since Admins already record any Match", async () => {
    const res = await give("u-casey", "admin");

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.admins.map((a: { id: string }) => a.id)).toEqual(["u-alex", "u-casey"]);
    expect(body.scorekeepers).toEqual([]);
    expect(rolesOf("u-casey")).toEqual(["founders-club:admin"]);
    expect(userRow("u-casey")).toMatchObject({ role: "admin", scorekeeperSince: null, scorekeeperGrantedByUserId: null });
    expect(audits().map((a) => a.actionType)).toEqual(["remove_scorekeeper", "grant_admin"]);
  });

  it("keeps the first grant when a role is given twice", async () => {
    await give("u-casey", "scorekeeper");

    expect(fake.db.clubRole.filter((r) => r.userId === "u-casey")).toHaveLength(1);
    expect(userRow("u-casey").scorekeeperSince).toEqual(EARLIER);
    expect(audits()).toEqual([]);
  });

  it.each(["admin", "scorekeeper"])("refuses a Guest the %s role", async (kind) => {
    const res = await give("u-sam", kind);

    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe("A Guest can't be an Admin or Scorekeeper until they add an email.");
    expect(rolesOf("u-sam")).toEqual([]);
  });

  it("doesn't make an Admin a Scorekeeper, who can already record any Match", async () => {
    const res = await give("u-alex", "scorekeeper");

    expect(res.status).toBe(409);
    expect(rolesOf("u-alex")).toEqual(["founders-club:admin"]);
  });

  it("changes nothing in another Club", async () => {
    account("u-reese", "Reese");
    role("u-reese", "scorekeeper", OTHER_CLUB);

    await give("u-reese", "admin");

    expect(rolesOf("u-reese")).toEqual(["club-riverside:scorekeeper", "founders-club:admin"]);
  });

  it("refuses an Account that doesn't exist, and a role that isn't one", async () => {
    expect((await give("u-nobody", "admin")).status).toBe(404);
    expect((await give("u-drew", "owner")).status).toBe(400);
  });
});

describe("removing a role", () => {
  it("removes an Admin when the Club keeps another, with the column in step and an audit", async () => {
    account("u-blake", "Blake", { role: "admin" });
    role("u-blake", "admin");

    const res = await remove("u-blake", "admin");

    expect(res.status).toBe(200);
    expect((await res.json()).admins.map((a: { id: string }) => a.id)).toEqual(["u-alex"]);
    expect(rolesOf("u-blake")).toEqual([]);
    expect(userRow("u-blake").role).toBe("user");
    expect(audits()).toEqual([
      { actionType: "remove_admin", entityId: "u-blake", adminUserId: "u-alex", metadata: { handle: "blake", clubId: FOUNDERS } },
    ]);
  });

  it("lets an Admin step down while another Admin remains", async () => {
    account("u-blake", "Blake", { role: "admin" });
    role("u-blake", "admin");

    expect((await remove("u-alex", "admin")).status).toBe(200);
    expect(rolesOf("u-alex")).toEqual([]);
  });

  it("never removes the last Admin, nor lets them step down", async () => {
    const res = await remove("u-alex", "admin");

    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe("The Club always needs an Admin. Make someone else an Admin first.");
    expect(rolesOf("u-alex")).toEqual(["founders-club:admin"]);
    expect(userRow("u-alex").role).toBe("admin");
    expect(audits()).toEqual([]);
  });

  it("counts only this Club's Admins for the last-Admin rule", async () => {
    account("u-reese", "Reese");
    role("u-reese", "admin", OTHER_CLUB);

    expect((await remove("u-alex", "admin")).status).toBe(409);
  });

  it("locks the Club while it counts, so two Admins can't remove each other at once", async () => {
    account("u-blake", "Blake", { role: "admin" });
    role("u-blake", "admin");

    await remove("u-blake", "admin");

    const lock = jest.mocked(prisma.$queryRaw).mock.calls[0]!;
    expect((lock[0] as unknown as string[]).join("?")).toBe('SELECT id FROM "Club" WHERE id = ? FOR UPDATE');
    expect(lock[1]).toBe(FOUNDERS);
  });

  it("removes a Scorekeeper, with the column cleared and an audit", async () => {
    const res = await remove("u-casey", "scorekeeper");

    expect((await res.json()).scorekeepers).toEqual([]);
    expect(rolesOf("u-casey")).toEqual([]);
    expect(userRow("u-casey")).toMatchObject({ scorekeeperSince: null, scorekeeperGrantedByUserId: null });
    expect(audits()[0]).toMatchObject({ actionType: "remove_scorekeeper", entityId: "u-casey" });
  });

  it("answers with the lists when the role was already gone", async () => {
    const res = await remove("u-drew", "scorekeeper");

    expect(res.status).toBe(200);
    expect(audits()).toEqual([]);
  });
});

describe("in the open Club (#78)", () => {
  it("manages the roles of the Club that's open, for one of its Admins", async () => {
    account("u-reese", "Reese", { openClubId: OTHER_CLUB });
    role("u-reese", "admin", OTHER_CLUB);
    signIn("u-reese");

    expect((await give("u-drew", "scorekeeper")).status).toBe(200);
    expect(rolesOf("u-drew")).toEqual([`${OTHER_CLUB}:scorekeeper`]);
    expect((await get()).status).toBe(200);
  });

  it("refuses an Admin of the Founders Club who has another Club open there", async () => {
    userRow("u-alex").openClubId = OTHER_CLUB;
    fake.db.player.push({ id: "p-alex", userId: "u-alex", deletedAt: null });
    fake.db.clubMember.push({ id: "cm-alex", clubId: OTHER_CLUB, playerId: "p-alex", leftAt: null });
    expect((await give("u-drew", "admin")).status).toBe(403);
    expect(rolesOf("u-drew")).toEqual([]);
  });

  it("lets the Vector Team make a Member with an email an Admin, when the Club's only Admin is a Guest who lost their phone", async () => {
    account("u-team", "Morgan", { vectorTeamSince: EARLIER, openClubId: OTHER_CLUB });
    role("u-sam", "admin", OTHER_CLUB);
    fake.db.player.push({ id: "p-drew", userId: "u-drew", deletedAt: null });
    fake.db.clubMember.push({ id: "cm-drew", clubId: OTHER_CLUB, playerId: "p-drew", leftAt: null });
    signIn("u-team");

    const res = await give("u-drew", "admin");

    expect(res.status).toBe(200);
    expect(rolesOf("u-drew")).toEqual([`${OTHER_CLUB}:admin`]);
    expect((await res.json()).admins.map((a: { id: string }) => a.id).sort()).toEqual(["u-drew", "u-sam"]);
    expect(audits().at(-1)).toMatchObject({ actionType: "grant_admin", adminUserId: "u-team" });
  });
});
