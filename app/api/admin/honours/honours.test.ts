/**
 * @jest-environment node
 *
 * Honours (#90): an Admin gives a Member of their Club an Honour, with a name
 * and an optional description, and can take it back. Refused in another Club,
 * for someone who isn't a Member, for a Scorekeeper, for a Guest, and for a
 * Guest Admin until they add an email. Achievements can't be given. The data
 * is in memory. Every name is made up.
 */

import { NextRequest } from "next/server";

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/db", () => ({ prisma: {} }));
jest.mock("next/cache", () => ({ revalidateTag: jest.fn() }));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { fakePrisma } from "@/lib/testing/fake-prisma";
import { GET, POST } from "./route";
import { POST as ANSWER } from "./[id]/route";

const HARBOUR = "club-harbour";
const RIVER = "club-river";
const fake = fakePrisma();

function signIn(userId: string) {
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: userId } } as never);
}

const give = (body: Record<string, unknown>) =>
  POST(new NextRequest("http://localhost/api/admin/honours", { method: "POST", body: JSON.stringify(body) }));
const takeBack = (id: string) =>
  ANSWER(new NextRequest(`http://localhost/api/admin/honours/${id}`, { method: "POST", body: JSON.stringify({ action: "take_back" }) }), {
    params: Promise.resolve({ id }),
  });
const list = async () => (await (await GET()).json()) as { honours: { id: string; playerName: string; name: string; description: string | null }[]; members: { id: string; displayName: string }[] };

function account(id: string, name: string, openClubId: string, extra: Record<string, unknown> = {}) {
  fake.db.user.push({ id, displayName: name, handle: name.toLowerCase(), openClubId, vectorTeamSince: null, ...extra });
}
function member(playerId: string, name: string, clubId: string, userId: string | null = null, leftAt: Date | null = null) {
  if (!fake.db.player.some((p) => p.id === playerId)) fake.db.player.push({ id: playerId, userId, displayName: name, deletedAt: null });
  fake.db.clubMember.push({ id: `cm-${clubId}-${playerId}`, clubId, playerId, leftAt });
}
const role = (userId: string, clubId: string, kind: "admin" | "scorekeeper") =>
  fake.db.clubRole.push({ id: `r-${userId}-${clubId}-${kind}`, clubId, userId, role: kind });

beforeEach(() => {
  Object.assign(prisma, fake.reset());
  for (const [id, name] of [[HARBOUR, "Harbour Paddlers"], [RIVER, "River Smashers"]]) {
    fake.db.club.push({ id, name, createdAt: new Date("2026-11-01"), closedAt: null, deletedAt: null, mergedIntoId: null });
  }
  account("u-alex", "Alex", HARBOUR);
  role("u-alex", HARBOUR, "admin");
  member("p-alex", "Alex", HARBOUR, "u-alex");
  member("p-blake", "Blake", HARBOUR);
  member("p-casey", "Casey", RIVER);
  signIn("u-alex");
});

it("gives an Honour to a Member, lists it, and takes it back", async () => {
  const res = await give({ playerId: "p-blake", name: "Most improved", description: "Autumn ladder" });
  expect(res.status).toBe(201);

  const { honours, members } = await list();
  expect(members.map((m) => m.displayName)).toEqual(["Alex", "Blake"]);
  expect(honours).toEqual([expect.objectContaining({ playerName: "Blake", name: "Most improved", description: "Autumn ladder" })]);

  expect((await takeBack(honours[0]!.id)).status).toBe(200);
  expect((await list()).honours).toEqual([]);
  expect((await takeBack(honours[0]!.id)).status).toBe(404);
});

it("gives one with no description", async () => {
  expect((await give({ playerId: "p-blake", name: "Iron wall" })).status).toBe(201);
  expect((await list()).honours[0]).toMatchObject({ name: "Iron wall", description: null });
});

it("refuses a Player who is only in another Club, and one who left", async () => {
  expect((await give({ playerId: "p-casey", name: "Most improved" })).status).toBe(404);
  member("p-drew", "Drew", HARBOUR, null, new Date("2026-12-01"));
  expect((await give({ playerId: "p-drew", name: "Most improved" })).status).toBe(404);
  expect((await list()).honours).toEqual([]);
});

it("won't take back an Honour given in another Club", async () => {
  account("u-river", "Rowan", RIVER);
  role("u-river", RIVER, "admin");
  signIn("u-river");
  await give({ playerId: "p-casey", name: "Top server" });
  const [honour] = (await list()).honours;

  signIn("u-alex");
  expect((await takeBack(honour!.id)).status).toBe(404);
  signIn("u-river");
  expect((await list()).honours).toHaveLength(1);
});

it("refuses a Scorekeeper and a Guest who isn't an Admin", async () => {
  account("u-sky", "Sky", HARBOUR);
  role("u-sky", HARBOUR, "scorekeeper");
  signIn("u-sky");
  expect((await give({ playerId: "p-blake", name: "Most improved" })).status).toBe(403);

  account("u-guest", "Gale", HARBOUR, { guestSince: new Date("2026-12-20") });
  signIn("u-guest");
  expect((await give({ playerId: "p-blake", name: "Most improved" })).status).toBe(403);
});

it("asks a Guest Admin to add an email first", async () => {
  account("u-gale", "Gale", HARBOUR, { guestSince: new Date("2026-12-20") });
  role("u-gale", HARBOUR, "admin");
  signIn("u-gale");

  const res = await give({ playerId: "p-blake", name: "Most improved" });
  expect(res.status).toBe(403);
  expect(await res.json()).toMatchObject({ error: "email_needed" });

  signIn("u-alex");
  await give({ playerId: "p-blake", name: "Most improved" });
  const [honour] = (await list()).honours;
  signIn("u-gale");
  expect((await takeBack(honour!.id)).status).toBe(403);
});

it("can't give an Achievement", async () => {
  const res = await give({ playerId: "p-blake", name: "Ten wins", kind: "achievement" });
  expect(res.status).toBe(400);
  expect((await list()).honours).toEqual([]);
});

it("needs a name, and keeps the name and description short", async () => {
  expect((await give({ playerId: "p-blake", name: "  " })).status).toBe(400);
  expect((await give({ playerId: "p-blake", name: "x".repeat(41) })).status).toBe(400);
  expect((await give({ playerId: "p-blake", name: "Most improved", description: "x".repeat(141) })).status).toBe(400);
});

it("lets the Vector Team give one in any Club", async () => {
  account("u-vt", "Vesper", RIVER, { vectorTeamSince: new Date("2026-01-01") });
  signIn("u-vt");
  expect((await give({ playerId: "p-casey", name: "Founding spirit" })).status).toBe(201);
});

it("refuses in a closed Club", async () => {
  fake.db.club.find((c) => c.id === HARBOUR)!.closedAt = new Date("2026-12-10");
  expect((await give({ playerId: "p-blake", name: "Most improved" })).status).toBe(409);
});
