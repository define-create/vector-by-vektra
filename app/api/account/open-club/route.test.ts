/**
 * Switching the open Club (#78): an Account can open any Club it's in, the
 * Vector Team any Club. The database is the in-memory fake. Every name is
 * made up.
 */

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/db", () => ({ prisma: {} }));

import { NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { fakePrisma } from "@/lib/testing/fake-prisma";
import { POST } from "./route";

const fake = fakePrisma();

beforeEach(() => {
  Object.assign(prisma, fake.reset());
  fake.db.club.push(
    { id: "founders-club", name: "Founders Club", timeZone: "America/New_York", createdAt: new Date("2026-01-01") },
    { id: "club-riverside", name: "Riverside", timeZone: "America/Chicago", createdAt: new Date("2026-06-01") },
  );
  fake.db.user.push(
    { id: "u-blake", openClubId: null, vectorTeamSince: null },
    { id: "u-team", openClubId: null, vectorTeamSince: new Date("2026-01-01") },
  );
  fake.db.player.push({ id: "p-blake", userId: "u-blake", deletedAt: null });
  fake.db.clubMember.push({ id: "m1", clubId: "founders-club", playerId: "p-blake", leftAt: null });
});

function signIn(userId: string | null) {
  jest.mocked(getServerSession).mockResolvedValue(userId && ({ user: { id: userId, role: "user" } } as never));
}

const open = (clubId: unknown) =>
  POST(new NextRequest("http://localhost/api/account/open-club", { method: "POST", body: JSON.stringify({ clubId }) }));

it("opens a Club the Account is in", async () => {
  fake.db.clubMember.push({ id: "m2", clubId: "club-riverside", playerId: "p-blake", leftAt: null });
  signIn("u-blake");
  const res = await open("club-riverside");
  expect(res.status).toBe(200);
  expect(fake.db.user.find((u) => u.id === "u-blake")!.openClubId).toBe("club-riverside");
});

it("refuses a Club the Account isn't in", async () => {
  signIn("u-blake");
  const res = await open("club-riverside");
  expect(res.status).toBe(403);
  expect(fake.db.user.find((u) => u.id === "u-blake")!.openClubId).toBeNull();
});

it("lets the Vector Team open any Club", async () => {
  signIn("u-team");
  expect((await open("club-riverside")).status).toBe(200);
});

it("refuses someone signed out, and a missing Club", async () => {
  signIn(null);
  expect((await open("club-riverside")).status).toBe(401);
  signIn("u-blake");
  expect((await open(42)).status).toBe(400);
});
