/**
 * @jest-environment node
 *
 * Where Badges show (#90): an Honour given in a Club shows next to the
 * Player's name in that Club only; a Badge given with no Club shows in every
 * Club; one taken back shows nowhere. Read as every Leaderboard and Podium
 * reads them, through the screens' data source. The data is in memory. Every
 * name is made up.
 */

import { NextRequest } from "next/server";

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/db", () => ({ prisma: {} }));
jest.mock("next/cache", () => ({ revalidateTag: jest.fn(), unstable_cache: (fn: unknown) => fn }));

import { getServerSession } from "next-auth";
import { revalidateTag } from "next/cache";
import { prisma } from "@/lib/db";
import { fakePrisma } from "@/lib/testing/fake-prisma";
import { databaseSourceFor } from "@/lib/screen-data/database";
import { GET, POST } from "./route";
import { POST as ANSWER } from "./[id]/route";

const HARBOUR = "club-harbour";
const RIVER = "club-river";
const fake = fakePrisma();

const give = (playerId: string, name: string) =>
  POST(new NextRequest("http://localhost/api/admin/honours", { method: "POST", body: JSON.stringify({ playerId, name }) }));
const takeBack = (id: string) =>
  ANSWER(new NextRequest(`http://localhost/api/admin/honours/${id}`, { method: "POST", body: JSON.stringify({ action: "take_back" }) }), {
    params: Promise.resolve({ id }),
  });
const shownIn = async (clubId: string) =>
  Object.fromEntries(await databaseSourceFor(clubId).badgesShown(["p-blake", "p-casey"]));

beforeEach(() => {
  Object.assign(prisma, fake.reset());
  for (const id of [HARBOUR, RIVER]) {
    fake.db.club.push({ id, name: id, createdAt: new Date("2026-11-01"), closedAt: null, deletedAt: null, mergedIntoId: null });
  }
  fake.db.user.push({ id: "u-alex", displayName: "Alex", handle: "alex", openClubId: HARBOUR, vectorTeamSince: null });
  fake.db.clubRole.push({ id: "r-alex", clubId: HARBOUR, userId: "u-alex", role: "admin" });
  for (const [id, name] of [["p-blake", "Blake"], ["p-casey", "Casey"]]) {
    fake.db.player.push({ id, userId: null, displayName: name, deletedAt: null });
    for (const clubId of [HARBOUR, RIVER]) fake.db.clubMember.push({ id: `cm-${clubId}-${id}`, clubId, playerId: id, leftAt: null });
  }
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: "u-alex" } } as never);
});

it("shows an Honour in its own Club only", async () => {
  await give("p-blake", "Most improved");

  expect(await shownIn(HARBOUR)).toEqual({ "p-blake": ["Most improved"] });
  expect(await shownIn(RIVER)).toEqual({});
  expect(revalidateTag).toHaveBeenCalledWith("event", "default");
});

it("shows a Badge given with no Club in every Club, before the Club's own", async () => {
  fake.db.badge.push({ id: "b-founders", name: "Founders", description: null, kind: "honour" });
  fake.db.givenBadge.push({
    id: "g-founders", playerId: "p-blake", badgeId: "b-founders", clubId: null,
    givenByUserId: null, givenAt: new Date("2026-12-24"), takenBackAt: null,
  });
  await give("p-blake", "Most improved");

  expect(await shownIn(HARBOUR)).toEqual({ "p-blake": ["Founders", "Most improved"] });
  expect(await shownIn(RIVER)).toEqual({ "p-blake": ["Founders"] });
});

it("no longer shows an Honour once it's taken back", async () => {
  await give("p-blake", "Most improved");
  await give("p-casey", "Iron wall");
  const { honours } = (await (await GET()).json()) as { honours: { id: string; name: string }[] };

  await takeBack(honours.find((h) => h.name === "Most improved")!.id);

  expect(await shownIn(HARBOUR)).toEqual({ "p-casey": ["Iron wall"] });
});
