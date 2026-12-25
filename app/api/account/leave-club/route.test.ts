/**
 * @jest-environment node
 *
 * Leaving a Club (#85): the membership and the Account's roles there end,
 * its Matches stay, the Club leaves the switcher, and the join link brings it
 * back. The last Admin can't leave. The data is in memory. Every name is made up.
 */

import { NextRequest } from "next/server";

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/db", () => ({ prisma: {} }));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { fakePrisma } from "@/lib/testing/fake-prisma";
import { clubsOf } from "@/lib/services/open-club";
import { joinAsMember } from "@/lib/services/joining";
import { LAST_ADMIN_LEAVING, POST } from "./route";

const CLUB = "club-harbour";
const fake = fakePrisma();

function signIn(userId: string | null) {
  jest.mocked(getServerSession).mockResolvedValue(userId && ({ user: { id: userId } } as never));
}

const leave = (clubId: unknown = CLUB) =>
  POST(new NextRequest("http://localhost/api/account/leave-club", { method: "POST", body: JSON.stringify({ clubId }) }));

function account(id: string, name: string, playerId: string | null) {
  fake.db.user.push({ id, displayName: name, handle: name.toLowerCase(), openClubId: CLUB, vectorTeamSince: null });
  if (playerId) {
    fake.db.player.push({ id: playerId, userId: id, displayName: name, deletedAt: null });
    fake.db.clubMember.push({ id: `cm-${playerId}`, clubId: CLUB, playerId, leftAt: null });
  }
}

const membership = (playerId: string) => fake.db.clubMember.find((m) => m.playerId === playerId)!;
const rolesOf = (userId: string) => fake.db.clubRole.filter((r) => r.userId === userId).map((r) => r.role);

beforeEach(() => {
  Object.assign(prisma, fake.reset());
  fake.db.club.push({ id: CLUB, name: "Harbour Paddlers", createdAt: new Date("2026-11-01"), closedAt: null, deletedAt: null });
  account("u-alex", "Alex", "p-alex");
  account("u-blake", "Blake", "p-blake");
  fake.db.clubRole.push({ id: "r-alex", clubId: CLUB, userId: "u-alex", role: "admin" });
  fake.db.match.push({ id: "m1", clubId: CLUB, voidedAt: null });
  fake.db.matchParticipant.push({ id: "mp1", matchId: "m1", playerId: "p-blake", team: 1 });
  signIn("u-blake");
});

it("ends the Member's membership, keeps their Matches, and takes the Club off their switcher", async () => {
  expect(await clubsOf(prisma, "u-blake")).toEqual([{ id: CLUB, name: "Harbour Paddlers" }]);

  const res = await leave();

  expect(res.status).toBe(200);
  expect(membership("p-blake").leftAt).toBeInstanceOf(Date);
  expect(fake.db.matchParticipant).toEqual([expect.objectContaining({ matchId: "m1", playerId: "p-blake" })]);
  expect(fake.db.match[0].voidedAt).toBeNull();
  expect(await clubsOf(prisma, "u-blake")).toEqual([]);
  expect(fake.db.auditEvent).toEqual([expect.objectContaining({ actionType: "leave_club", entityId: CLUB, clubId: CLUB })]);
});

it("brings them back when they join with the link again", async () => {
  await leave();
  expect(await joinAsMember("u-blake", CLUB)).toBe("joined");
  expect(membership("p-blake").leftAt).toBeNull();
  expect(await clubsOf(prisma, "u-blake")).toEqual([{ id: CLUB, name: "Harbour Paddlers" }]);
});

it("ends an Admin's roles too, when another Admin stays", async () => {
  fake.db.clubRole.push({ id: "r-blake", clubId: CLUB, userId: "u-blake", role: "admin" });
  expect((await leave()).status).toBe(200);
  expect(rolesOf("u-blake")).toEqual([]);
  expect(rolesOf("u-alex")).toEqual(["admin"]);
});

it("lets an Admin who isn't a Member step away", async () => {
  fake.db.user.push({ id: "u-casey", displayName: "Casey", handle: "casey", vectorTeamSince: null });
  fake.db.clubRole.push({ id: "r-casey", clubId: CLUB, userId: "u-casey", role: "admin" });
  signIn("u-casey");
  expect((await leave()).status).toBe(200);
  expect(await clubsOf(prisma, "u-casey")).toEqual([]);
});

it("stops the last Admin leaving", async () => {
  signIn("u-alex");
  const res = await leave();
  expect(res.status).toBe(409);
  expect((await res.json()).error).toBe(LAST_ADMIN_LEAVING);
  expect(membership("p-alex").leftAt).toBeNull();
  expect(rolesOf("u-alex")).toEqual(["admin"]);
});

it("answers 404 for a Club they aren't in, or already left", async () => {
  await leave();
  expect((await leave()).status).toBe(404);
  expect((await leave("club-elsewhere")).status).toBe(404);
});

it("needs a signed-in Account and a Club", async () => {
  expect((await leave(42)).status).toBe(400);
  signIn(null);
  expect((await leave()).status).toBe(401);
});
