/**
 * GET /api/tags: the Events of the Matches this Account recorded, for Home's
 * filter. Every name is made up.
 */

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/db", () => ({ prisma: { match: { findMany: jest.fn() }, user: { findUnique: jest.fn(async () => ({ openClubId: null, vectorTeamSince: null, player: { deletedAt: null, clubMemberships: [{ clubId: "founders-club" }] }, clubRoles: [] })) } } }));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { GET } from "./route";

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: "user-1" } } as never);
});

it("lists each Event once, the one with the latest Match first", async () => {
  jest.mocked(prisma.match.findMany).mockResolvedValue([
    { tag: "Winter League", matchDate: new Date("2026-12-20") },
    { tag: "Holiday Cup", matchDate: new Date("2026-12-18") },
    { tag: "Winter League", matchDate: new Date("2026-12-13") },
  ] as never);

  const res = await GET();

  expect(await res.json()).toEqual({ tags: ["Winter League", "Holiday Cup"] });
});

it("reads only the open Club's Matches this Account recorded that have an Event and aren't Void", async () => {
  jest.mocked(prisma.match.findMany).mockResolvedValue([] as never);
  await GET();
  expect(prisma.match.findMany).toHaveBeenCalledWith({
    where: { clubId: "founders-club", enteredByUserId: "user-1", tag: { not: null }, voidedAt: null },
    select: { tag: true, matchDate: true },
    orderBy: { matchDate: "desc" },
  });
});

it("is for signed-in Accounts only", async () => {
  jest.mocked(getServerSession).mockResolvedValue(null);
  expect((await GET()).status).toBe(401);
});
