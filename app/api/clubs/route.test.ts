/**
 * Starting another Club from the switcher (#83): a Member of a Club names a
 * new one and is its Admin, within the Club limit. The database is mocked.
 * Every name is made up.
 */

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/db", () => ({ prisma: {} }));

import { NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { POST } from "./route";

/** Sam, a Member of the Founders Club with an email. */
const SAM = {
  id: "user-sam",
  displayName: "Sam",
  guestSince: null as Date | null,
  clubLimit: null as number | null,
  openClubId: null,
  vectorTeamSince: null,
  clubRoles: [] as { clubId: string }[],
  player: { id: "p-sam", deletedAt: null, clubMemberships: [{ clubId: "founders-club" }] as { clubId: string }[] },
};

let account: typeof SAM;
let started: number;
const tx = {
  $queryRaw: jest.fn<Promise<unknown[]>, unknown[]>(async () => []),
  club: { count: jest.fn(async () => started), create: jest.fn(async ({ data }) => ({ id: "club-new", name: data.name, timeZone: data.timeZone })) },
  clubRole: { create: jest.fn() },
  clubMember: { create: jest.fn() },
  user: { update: jest.fn() },
};

const startClub = (body: unknown) =>
  POST(new NextRequest("http://localhost/api/clubs", { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => {
  jest.clearAllMocks();
  account = structuredClone(SAM);
  started = 1;
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: SAM.id, role: "user" } } as never);
  Object.assign(prisma, {
    user: { findUnique: jest.fn(async () => account) },
    club: { count: jest.fn(async () => started), findUnique: jest.fn(async () => ({ name: "Founders Club", timeZone: "America/New_York" })) },
    $transaction: jest.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
  });
});

it("starts the Club as named, in the phone's time zone, with Sam its Admin and a Member, and opens it", async () => {
  const res = await startClub({ name: "  Sam's games   2 ", timeZone: "Europe/London" });

  expect(res.status).toBe(201);
  expect(await res.json()).toEqual({ club: { id: "club-new", name: "Sam's games 2" } });
  expect(tx.club.create).toHaveBeenCalledWith(
    expect.objectContaining({ data: { name: "Sam's games 2", timeZone: "Europe/London", createdByUserId: SAM.id } }),
  );
  expect(tx.clubRole.create).toHaveBeenCalledWith({ data: { clubId: "club-new", userId: SAM.id, role: "admin" } });
  expect(tx.clubMember.create).toHaveBeenCalledWith({ data: { clubId: "club-new", playerId: "p-sam" } });
  expect(tx.user.update).toHaveBeenCalledWith({ where: { id: SAM.id }, data: { openClubId: "club-new" } });
});

it("uses New York's time zone when the phone's isn't a real one", async () => {
  await startClub({ name: "Sam's games 2", timeZone: "Mars/Olympus" });
  expect(tx.club.create.mock.calls[0][0].data.timeZone).toBe("America/New_York");
});

it("isn't for a Guest: a Guest starts a Club only by recording a first Match", async () => {
  account.guestSince = new Date("2026-12-01");
  started = 0;
  const res = await startClub({ name: "Sam's games 2" });
  expect(res.status).toBe(403);
  expect(prisma.$transaction).not.toHaveBeenCalled();
});

it.each([
  ["an Account with an email that started 3", {}, 3],
  ["an Account whose own limit of 4 is used", { clubLimit: 4 }, 4],
])("refuses %s, and starts nothing", async (_who, more, count) => {
  Object.assign(account, more);
  started = count;
  const res = await startClub({ name: "One more", timeZone: "Europe/London" });

  expect(res.status).toBe(403);
  expect(await res.json()).toMatchObject({ error: "club_limit", message: expect.any(String) });
  expect(prisma.$transaction).not.toHaveBeenCalled();
});

it("refuses, starting nothing, when another Club was started at the same moment and used the last place", async () => {
  started = 2;
  tx.club.count.mockResolvedValueOnce(3);

  const res = await startClub({ name: "One more" });

  expect(res.status).toBe(403);
  expect(await res.json()).toMatchObject({ error: "club_limit" });
  const lock = tx.$queryRaw.mock.calls[0]![0] as unknown as string[];
  expect(lock.join("?")).toBe('SELECT id FROM "User" WHERE id = ? FOR UPDATE');
  expect(tx.club.create).not.toHaveBeenCalled();
});

it("lets the Vector Team's raised limit through", async () => {
  account.clubLimit = 5;
  started = 3;
  expect((await startClub({ name: "One more" })).status).toBe(201);
});

it("isn't for an Account in no Club: its first Match starts one", async () => {
  account.player.clubMemberships = [];
  const res = await startClub({ name: "Sam's games" });
  expect(res.status).toBe(409);
  expect(prisma.$transaction).not.toHaveBeenCalled();
});

it("asks for a name", async () => {
  const res = await startClub({ name: "   " });
  expect(res.status).toBe(400);
  expect(prisma.$transaction).not.toHaveBeenCalled();
});

it("needs an Account", async () => {
  jest.mocked(getServerSession).mockResolvedValue(null);
  expect((await startClub({ name: "Sam's games 2" })).status).toBe(401);
});
