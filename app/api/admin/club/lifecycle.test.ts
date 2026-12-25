/**
 * @jest-environment node
 *
 * An Admin removes Members, closes the Club and deletes it (#85); the Vector
 * Team deletes one with Matches, which voids them and recalculates Ratings.
 * The data is in memory. Every name is made up.
 */

import { NextRequest } from "next/server";

jest.mock("@/lib/db", () => ({ prisma: {} }));
jest.mock("@/lib/admin-access", () => ({ signedInAdmin: jest.fn() }));
jest.mock("next/cache", () => ({ revalidateTag: jest.fn() }));
jest.mock("@/lib/services/recompute", () => ({ runRecompute: jest.fn(async () => ({})) }));

import { prisma } from "@/lib/db";
import { signedInAdmin } from "@/lib/admin-access";
import { runRecompute } from "@/lib/services/recompute";
import { fakePrisma } from "@/lib/testing/fake-prisma";
import { clubsOf, openClubIdOf } from "@/lib/services/open-club";
import { clubsLeftToStart } from "@/lib/services/start-club";
import { DELETE as removeMember, GET as listMembers, LAST_ADMIN_REMOVED } from "./members/route";
import { POST as close } from "./close/route";
import { DELETE as deleteClub, GET as readClub, HAS_MATCHES } from "./route";

const CLUB = "club-harbour";
const fake = fakePrisma();

function actAs(userId: string, more: { vectorTeam?: boolean; closed?: boolean; clubId?: string } = {}) {
  jest.mocked(signedInAdmin).mockResolvedValue({ userId, clubId: CLUB, vectorTeam: false, closed: false, ...more });
}

function person(id: string, name: string, playerId: string, admin = false) {
  fake.db.user.push({ id, displayName: name, handle: name.toLowerCase(), openClubId: CLUB, vectorTeamSince: null });
  fake.db.player.push({ id: playerId, userId: id, displayName: name, deletedAt: null });
  fake.db.clubMember.push({ id: `cm-${playerId}`, clubId: CLUB, playerId, leftAt: null });
  if (admin) fake.db.clubRole.push({ id: `r-${id}`, clubId: CLUB, userId: id, role: "admin" });
}

const remove = (playerId: string) =>
  removeMember(new NextRequest(`http://localhost/api/admin/club/members?playerId=${playerId}`, { method: "DELETE" }));
const club = () => fake.db.club.find((c) => c.id === CLUB)!;
const actions = () => fake.db.auditEvent.map((a) => a.actionType);

beforeEach(() => {
  jest.clearAllMocks();
  Object.assign(prisma, fake.reset());
  fake.db.club.push({ id: CLUB, name: "Harbour Paddlers", createdByUserId: "u-alex", createdAt: new Date("2026-11-01"), closedAt: null, deletedAt: null });
  person("u-alex", "Alex", "p-alex", true);
  person("u-blake", "Blake", "p-blake");
  fake.db.player.push({ id: "p-casey", userId: null, displayName: "Casey", deletedAt: null });
  fake.db.clubMember.push({ id: "cm-casey", clubId: CLUB, playerId: "p-casey", leftAt: null });
  actAs("u-alex");
});

describe("removing a Member", () => {
  it("lists the Club's current Members by name", async () => {
    fake.db.clubMember.push({ id: "cm-gone", clubId: CLUB, playerId: "p-gone", leftAt: new Date("2026-12-01") });
    const res = await listMembers();
    expect((await res.json()).members.map((m: { displayName: string }) => m.displayName)).toEqual(["Alex", "Blake", "Casey"]);
  });

  it("ends their membership and roles, keeps their Matches, and takes the Club off their switcher", async () => {
    fake.db.clubRole.push({ id: "r-blake", clubId: CLUB, userId: "u-blake", role: "scorekeeper" });
    fake.db.matchParticipant.push({ id: "mp1", matchId: "m1", playerId: "p-blake", team: 1 });

    expect((await remove("p-blake")).status).toBe(200);

    expect(fake.db.clubMember.find((m) => m.playerId === "p-blake")!.leftAt).toBeInstanceOf(Date);
    expect(fake.db.clubRole.filter((r) => r.userId === "u-blake")).toEqual([]);
    expect(fake.db.matchParticipant).toHaveLength(1);
    expect(await clubsOf(prisma, "u-blake")).toEqual([]);
    expect(actions()).toEqual(["remove_scorekeeper", "remove_member"]);
  });

  it("removes an Unclaimed Player too", async () => {
    expect((await remove("p-casey")).status).toBe(200);
    expect((await (await listMembers()).json()).members).toHaveLength(2);
  });

  it("can't remove the last Admin", async () => {
    const res = await remove("p-alex");
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe(LAST_ADMIN_REMOVED);
    expect(fake.db.clubMember.find((m) => m.playerId === "p-alex")!.leftAt).toBeNull();
  });

  it("answers 404 for someone who isn't a Member", async () => {
    await remove("p-blake");
    expect((await remove("p-blake")).status).toBe(404);
  });

  it("still removes Members in a closed Club", async () => {
    actAs("u-alex", { closed: true });
    expect((await remove("p-blake")).status).toBe(200);
  });

  it("is for Admins only", async () => {
    jest.mocked(signedInAdmin).mockResolvedValue(null);
    expect((await remove("p-blake")).status).toBe(403);
    expect((await listMembers()).status).toBe(403);
  });
});

describe("closing", () => {
  it("closes the Club once, and it still counts towards the Club limit", async () => {
    expect((await close()).status).toBe(200);
    const closedAt = club().closedAt;
    expect(closedAt).toBeInstanceOf(Date);
    expect((await close()).status).toBe(200);
    expect(club().closedAt).toBe(closedAt);
    expect(actions()).toEqual(["close_club"]);
    expect(await clubsLeftToStart(prisma, { id: "u-alex", displayName: "Alex", clubLimit: null, guestSince: null })).toBe(2);
  });

  it("is for Admins only", async () => {
    jest.mocked(signedInAdmin).mockResolvedValue(null);
    expect((await close()).status).toBe(403);
    expect(club().closedAt).toBeNull();
  });
});

describe("deleting", () => {
  it("lets an Admin delete a Club with no Matches: it leaves every switcher and stops counting", async () => {
    fake.db.match.push({ id: "m-void", clubId: CLUB, voidedAt: new Date("2026-12-01") });
    expect(await (await readClub()).json()).toEqual({ name: "Harbour Paddlers", closed: false, matches: 0, mayDelete: true, mayClose: true });

    const res = await deleteClub();

    expect(res.status).toBe(200);
    expect(club().deletedAt).toBeInstanceOf(Date);
    expect(await clubsOf(prisma, "u-alex")).toEqual([]);
    expect(await clubsOf(prisma, "u-blake")).toEqual([]);
    expect(await openClubIdOf(prisma, "u-alex")).toBe("no-club");
    expect(await clubsLeftToStart(prisma, { id: "u-alex", displayName: "Alex", clubLimit: null, guestSince: null })).toBe(3);
    expect(runRecompute).not.toHaveBeenCalled();
    expect(actions()).toEqual(["delete_club"]);
  });

  it("refuses an Admin when the Club has Matches", async () => {
    fake.db.match.push({ id: "m1", clubId: CLUB, voidedAt: null });
    expect((await (await readClub()).json()).mayDelete).toBe(false);

    const res = await deleteClub();

    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe(HAS_MATCHES);
    expect(club().deletedAt).toBeNull();
    expect(fake.db.match[0].voidedAt).toBeNull();
  });

  it("lets the Vector Team delete one with Matches: they're voided, its Dispute settled, and Ratings recalculated", async () => {
    fake.db.match.push({ id: "m1", clubId: CLUB, voidedAt: null }, { id: "m2", clubId: CLUB, voidedAt: null });
    fake.db.match.push({ id: "m-other", clubId: "club-elsewhere", voidedAt: null });
    fake.db.dispute.push({ id: "d1", matchId: "m1", status: "open" });
    fake.db.user.push({ id: "u-team", displayName: "Team", handle: "team", vectorTeamSince: new Date("2026-01-01") });
    actAs("u-team", { vectorTeam: true });
    expect((await (await readClub()).json()).mayDelete).toBe(true);

    const res = await deleteClub();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, voided: 2 });
    expect(fake.db.match.filter((m) => m.clubId === CLUB).every((m) => m.voidedAt instanceof Date)).toBe(true);
    expect(fake.db.match.find((m) => m.id === "m-other")!.voidedAt).toBeNull();
    expect(fake.db.dispute[0].status).toBe("adjusted");
    expect(runRecompute).toHaveBeenCalledTimes(1);
    expect(await clubsOf(prisma, "u-team")).toEqual([]);
  });

  it("never closes or deletes the Founders Club", async () => {
    fake.db.club.push({ id: "founders-club", name: "Founders Club", createdAt: new Date("2025-01-01"), closedAt: null, deletedAt: null });
    actAs("u-team", { vectorTeam: true, clubId: "founders-club" });
    expect(await (await readClub()).json()).toEqual(expect.objectContaining({ mayDelete: false, mayClose: false }));
    expect((await deleteClub()).status).toBe(409);
    expect((await close()).status).toBe(409);
    expect(fake.db.club.find((c) => c.id === "founders-club")).toEqual(expect.objectContaining({ closedAt: null, deletedAt: null }));
  });

  it("is for Admins only", async () => {
    jest.mocked(signedInAdmin).mockResolvedValue(null);
    expect((await deleteClub()).status).toBe(403);
    expect(club().deletedAt).toBeNull();
  });
});
