/**
 * @jest-environment node
 *
 * Where Badges show (#90): an Honour given in a Club shows next to the
 * Player's name in that Club only; a Badge given with no Club shows in every
 * Club; one taken back shows nowhere. They show in the list's order, each
 * once, with what they mean and the Club they were given in (#109). Read as
 * every Leaderboard and Podium reads them, through the screens' data source.
 * The data is in memory. Every name is made up.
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
import { TEST_BADGES } from "@/lib/testing/honours-list";
import { databaseSourceFor } from "@/lib/screen-data/database";
import { GET, POST } from "./route";
import { POST as ANSWER } from "./[id]/route";

const HARBOUR = "club-harbour";
const RIVER = "club-river";
const fake = fakePrisma();

const give = (playerId: string, badgeId: string) =>
  POST(new NextRequest("http://localhost/api/admin/honours", { method: "POST", body: JSON.stringify({ playerId, badgeId }) }));
const takeBack = (id: string) =>
  ANSWER(new NextRequest(`http://localhost/api/admin/honours/${id}`, { method: "POST", body: JSON.stringify({ action: "take_back" }) }), {
    params: Promise.resolve({ id }),
  });
/** The names of the Badges each Player shows in the Club. */
const shownIn = async (clubId: string) =>
  Object.fromEntries(
    [...(await databaseSourceFor(clubId).badgesShown(["p-blake", "p-casey"]))].map(([id, badges]) => [id, badges.map((b) => b.name)]),
  );
const CHAMPION = "honour_club_champion";
const IMPROVED = "honour_most_improved";
const GOOD_SPORT = "honour_good_sport";
/** The Founders Badge, given with no Club, as #91 will give it. */
function founders(playerId: string, id = `g-founders-${playerId}`) {
  fake.db.givenBadge.push({
    id, playerId, badgeId: "honour_founders", clubId: null, note: null,
    givenByUserId: null, givenAt: new Date("2026-12-24"), takenBackAt: null,
  });
}

beforeEach(() => {
  Object.assign(prisma, fake.reset());
  fake.db.badge.push(...TEST_BADGES.map((b) => ({ ...b })));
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

it("shows an Honour in its own Club only, with what it means", async () => {
  await give("p-blake", IMPROVED);

  expect(await shownIn(HARBOUR)).toEqual({ "p-blake": ["Most Improved"] });
  expect(await shownIn(RIVER)).toEqual({});
  expect((await databaseSourceFor(HARBOUR).badgesShown(["p-blake"])).get("p-blake")).toEqual([
    { id: "honour_most_improved", kind: "honour", name: "Most Improved", description: "The biggest step up, as the Club sees it.", clubName: HARBOUR },
  ]);
  expect(revalidateTag).toHaveBeenCalledWith("event", "default");
});

it("says which Club each Badge was given in, and none for one that shows in every Club (#109)", async () => {
  founders("p-blake");
  await give("p-blake", IMPROVED);

  const blake = (await databaseSourceFor(HARBOUR).badgesShown(["p-blake"])).get("p-blake") ?? [];
  expect(blake.map((b) => [b.name, b.clubName])).toEqual([["Founders", null], ["Most Improved", HARBOUR]]);
});

it("shows a Badge given with no Club in every Club, and Badges in the list's order", async () => {
  await give("p-blake", GOOD_SPORT);
  await give("p-blake", CHAMPION);
  founders("p-blake");

  expect(await shownIn(HARBOUR)).toEqual({ "p-blake": ["Founders", "Club Champion", "Good Sport"] });
  expect(await shownIn(RIVER)).toEqual({ "p-blake": ["Founders"] });
});

it("shows each Badge once", async () => {
  founders("p-blake", "g-1");
  founders("p-blake", "g-2");

  expect(await shownIn(RIVER)).toEqual({ "p-blake": ["Founders"] });
});

it("no longer shows an Honour once it's taken back, or once it moved", async () => {
  await give("p-blake", IMPROVED);
  await give("p-casey", GOOD_SPORT);
  await give("p-blake", CHAMPION);
  const { honours } = (await (await GET()).json()) as { honours: { id: string; name: string }[] };

  await takeBack(honours.find((h) => h.name === "Most Improved")!.id);
  await give("p-casey", CHAMPION);

  expect(await shownIn(HARBOUR)).toEqual({ "p-casey": ["Club Champion", "Good Sport"] });
});
