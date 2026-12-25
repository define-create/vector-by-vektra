/**
 * @jest-environment node
 *
 * An Account makes its Player (POST /api/players): a Member of the open
 * Club, unless that Club is closed (#85), which gains no Members. The data is
 * in memory. Every name is made up.
 */

import { NextRequest } from "next/server";

jest.mock("next-auth", () => ({ getServerSession: jest.fn(async () => ({ user: { id: "u-riley" } })) }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("next/cache", () => ({ revalidateTag: jest.fn() }));
jest.mock("@/lib/db", () => ({ prisma: {} }));
jest.mock("@/lib/services/open-club", () => ({ openClubIdOf: jest.fn(async () => "club-harbour") }));

import { prisma } from "@/lib/db";
import { fakePrisma } from "@/lib/testing/fake-prisma";
import { POST } from "./route";

const fake = fakePrisma();
const make = () =>
  POST(new NextRequest("http://localhost/api/players", { method: "POST", body: JSON.stringify({ displayName: "Riley Park" }) }));

beforeEach(() => {
  Object.assign(prisma, fake.reset());
  fake.db.user.push({ id: "u-riley", displayName: "Riley Park", emailVerifiedAt: new Date("2026-12-01") });
});

it("makes the Player a Member of the open Club", async () => {
  fake.db.club.push({ id: "club-harbour", name: "Harbour Lane", closedAt: null });
  expect((await make()).status).toBe(201);
  expect(fake.db.player[0].clubMemberships).toEqual({ create: { clubId: "club-harbour" } });
});

it("makes it a Member of no Club when the open Club is closed", async () => {
  fake.db.club.push({ id: "club-harbour", name: "Harbour Lane", closedAt: new Date("2026-12-10") });
  expect((await make()).status).toBe(201);
  expect(fake.db.player[0].clubMemberships).toBeUndefined();
  expect(fake.db.auditEvent[0].clubId).toBeNull();
});
