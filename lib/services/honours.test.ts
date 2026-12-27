/**
 * @jest-environment node
 *
 * Honours through a Player merge, and as a Player sees them on Profile (#90).
 * A merge keeps one of each Honour per Player per Club: where both Players
 * hold one, the kept Player's stays. The data is in memory. Every name is
 * made up.
 */

jest.mock("@/lib/db", () => ({ prisma: {} }));

import { prisma } from "@/lib/db";
import { fakePrisma } from "@/lib/testing/fake-prisma";
import { TEST_BADGES } from "@/lib/testing/honours-list";
import { mergePlayers } from "@/lib/services/merge-players";
import { badgesHeldBy, badgesShownIn } from "@/lib/services/honours";

const HARBOUR = "club-harbour";
const RIVER = "club-river";
const fake = fakePrisma();

function given(id: string, playerId: string, badgeId: string, clubId: string | null, note: string | null = null) {
  fake.db.givenBadge.push({
    id, playerId, badgeId, clubId, note, givenByUserId: null,
    givenAt: new Date(`2026-12-${10 + fake.db.givenBadge.length}`), takenBackAt: null, takenBackByUserId: null,
  });
}
const names = async (clubId: string, playerId: string) =>
  ((await badgesShownIn(prisma, clubId, [playerId])).get(playerId) ?? []).map((b) => b.name);

beforeEach(() => {
  Object.assign(prisma, fake.reset());
  fake.db.badge.push(...TEST_BADGES.map((b) => ({ ...b })));
  fake.db.club.push({ id: HARBOUR, name: "Harbour Paddlers" }, { id: RIVER, name: "River Smashers" });
  fake.db.player.push(
    { id: "p-keep", userId: null, displayName: "Jordan", deletedAt: null },
    { id: "p-dupe", userId: null, displayName: "Jordan B", deletedAt: null },
  );
});

it("keeps one of each Honour in a Club when two Players who both hold it are merged", async () => {
  given("g-keep", "p-keep", "honour_most_improved", HARBOUR);
  given("g-dupe", "p-dupe", "honour_most_improved", HARBOUR);
  given("g-dupe-river", "p-dupe", "honour_most_improved", RIVER);
  given("g-keep-founders", "p-keep", "honour_founders", null);
  given("g-dupe-founders", "p-dupe", "honour_founders", null);

  expect(await mergePlayers("p-keep", "p-dupe")).toMatchObject({ ok: true });

  expect(await names(HARBOUR, "p-keep")).toEqual(["Founders", "Most Improved"]);
  expect(await names(RIVER, "p-keep")).toEqual(["Founders", "Most Improved"]);
  const live = fake.db.givenBadge.filter((g) => g.takenBackAt === null).map((g) => g.id).sort();
  expect(live).toEqual(["g-dupe-river", "g-keep", "g-keep-founders"]);
});

it("lists the Badges a Player holds for their Profile, in the list's order, with their notes", async () => {
  given("g-1", "p-keep", "honour_good_sport", RIVER, "Always calls it fair");
  given("g-2", "p-keep", "honour_club_champion", HARBOUR);
  given("g-3", "p-keep", "honour_founders", null);
  given("g-4", "p-keep", "honour_most_improved", HARBOUR);
  fake.db.givenBadge.find((g) => g.id === "g-4")!.takenBackAt = new Date("2026-12-20");

  expect(await badgesHeldBy(prisma, "p-keep")).toEqual([
    { givenId: "g-3", id: "honour_founders", kind: "honour", name: "Founders", description: "Here from the start.", clubName: null, note: null },
    { givenId: "g-2", id: "honour_club_champion", kind: "honour", name: "Club Champion", description: "Won the Club's own championship.", clubName: "Harbour Paddlers", note: null },
    { givenId: "g-1", id: "honour_good_sport", kind: "honour", name: "Good Sport", description: "Plays the right way.", clubName: "River Smashers", note: "Always calls it fair" },
  ]);
});
