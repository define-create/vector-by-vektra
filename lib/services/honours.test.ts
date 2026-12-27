/**
 * @jest-environment node
 *
 * Honours through a Player merge, and as a Player sees them on Profile (#90).
 * A merge keeps one of each Honour per Player per Club: where both Players
 * hold one, the kept Player's stays. A Player chooses which 2 of their Badges
 * show beside their name (#111): the chosen ones that show in a Club come
 * first, then list order. The data is in memory. Every name is made up.
 */

jest.mock("@/lib/db", () => ({ prisma: {} }));

import { prisma } from "@/lib/db";
import { fakePrisma } from "@/lib/testing/fake-prisma";
import { TEST_BADGES } from "@/lib/testing/honours-list";
import { mergePlayers } from "@/lib/services/merge-players";
import { badgesHeldBy, badgesShownIn, chooseBadge } from "@/lib/services/honours";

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
  // Each one the merge took back is in the Audit Log, against the kept Player.
  const takenBack = fake.db.auditEvent.filter((a) => a.actionType === "take_back_honour");
  expect(takenBack.map((a) => [a.entityId, a.clubId, a.adminUserId, a.metadata])).toEqual([
    ["p-keep", HARBOUR, null, { name: "Most Improved", byMerge: true }],
    ["p-keep", null, null, { name: "Founders", byMerge: true }],
  ]);
});

it("lists the Badges a Player holds for their Profile, in the list's order, with their notes", async () => {
  given("g-1", "p-keep", "honour_good_sport", RIVER, "Always calls it fair");
  given("g-2", "p-keep", "honour_club_champion", HARBOUR);
  given("g-3", "p-keep", "honour_founders", null);
  given("g-4", "p-keep", "honour_most_improved", HARBOUR);
  fake.db.givenBadge.find((g) => g.id === "g-4")!.takenBackAt = new Date("2026-12-20");

  expect(await badgesHeldBy(prisma, "p-keep")).toEqual([
    { givenId: "g-3", id: "honour_founders", kind: "honour", name: "Founders", description: "Here from the start.", clubName: null, note: null, chosen: false },
    { givenId: "g-2", id: "honour_club_champion", kind: "honour", name: "Club Champion", description: "Won the Club's own championship.", clubName: "Harbour Paddlers", note: null, chosen: false },
    { givenId: "g-1", id: "honour_good_sport", kind: "honour", name: "Good Sport", description: "Plays the right way.", clubName: "River Smashers", note: "Always calls it fair", chosen: false },
  ]);
});

/** Marks a given badge, in the data, as chosen by its holder at the time given. */
const markChosen = (id: string, at: string) => {
  fake.db.givenBadge.find((g) => g.id === id)!.chosenAt = new Date(at);
};
/** Takes a given badge back, in the data. */
const markTakenBack = (id: string) => {
  fake.db.givenBadge.find((g) => g.id === id)!.takenBackAt = new Date("2026-12-22");
};
/** The given badges the Player has chosen, as their Profile sees them. */
const chosenBy = async (playerId: string) => (await badgesHeldBy(prisma, playerId)).filter((b) => b.chosen).map((b) => b.givenId);
const NOW = new Date("2026-12-27T10:00:00Z");
const choose = (givenId: string, show: boolean, swapOutGivenId: string | null = null, playerId = "p-keep") =>
  chooseBadge(prisma, { playerId, givenId, show, swapOutGivenId }, NOW);

it("shows the chosen Badges first, oldest choice first, then the rest in list order, each once", async () => {
  given("g-1", "p-keep", "honour_founders", null);
  given("g-2", "p-keep", "honour_club_champion", HARBOUR);
  given("g-3", "p-keep", "honour_most_improved", HARBOUR);
  given("g-4", "p-keep", "honour_good_sport", HARBOUR);
  expect(await names(HARBOUR, "p-keep")).toEqual(["Founders", "Club Champion", "Most Improved", "Good Sport"]);

  markChosen("g-4", "2026-12-20");
  markChosen("g-3", "2026-12-21");

  expect(await names(HARBOUR, "p-keep")).toEqual(["Good Sport", "Most Improved", "Founders", "Club Champion"]);
});

it("leaves a choice that doesn't show in this Club to list order", async () => {
  given("g-1", "p-keep", "honour_founders", null);
  given("g-2", "p-keep", "honour_club_champion", HARBOUR);
  given("g-3", "p-keep", "honour_good_sport", RIVER);
  markChosen("g-3", "2026-12-20");

  expect(await names(HARBOUR, "p-keep")).toEqual(["Founders", "Club Champion"]);
  expect(await names(RIVER, "p-keep")).toEqual(["Good Sport", "Founders"]);
});

it("falls back to list order when a chosen Badge is taken back, and keeps the other choice", async () => {
  given("g-1", "p-keep", "honour_founders", null);
  given("g-2", "p-keep", "honour_club_champion", HARBOUR);
  given("g-3", "p-keep", "honour_most_improved", HARBOUR);
  given("g-4", "p-keep", "honour_good_sport", HARBOUR);
  markChosen("g-3", "2026-12-20");
  markChosen("g-4", "2026-12-21");
  markTakenBack("g-3");

  expect(await names(HARBOUR, "p-keep")).toEqual(["Good Sport", "Founders", "Club Champion"]);
  expect(await chosenBy("p-keep")).toEqual(["g-4"]);
});

it("lets a Player choose a Badge to show beside their name, and stop showing it", async () => {
  given("g-1", "p-keep", "honour_founders", null);
  given("g-2", "p-keep", "honour_good_sport", HARBOUR);

  expect(await choose("g-2", true)).toBe("chosen");
  expect(await names(HARBOUR, "p-keep")).toEqual(["Good Sport", "Founders"]);
  expect((await badgesHeldBy(prisma, "p-keep")).map((b) => [b.name, b.chosen])).toEqual([["Founders", false], ["Good Sport", true]]);

  expect(await choose("g-2", false)).toBe("stopped");
  expect(await names(HARBOUR, "p-keep")).toEqual(["Founders", "Good Sport"]);
});

it("needs a swap for a third choice, and swaps in one step", async () => {
  given("g-1", "p-keep", "honour_founders", null);
  given("g-2", "p-keep", "honour_club_champion", HARBOUR);
  given("g-3", "p-keep", "honour_good_sport", RIVER);
  expect(await choose("g-1", true)).toBe("chosen");
  expect(await choose("g-3", true)).toBe("chosen");

  expect(await choose("g-2", true)).toBe("swap_needed");
  expect(await choose("g-2", true, "g-2")).toBe("swap_not_chosen");
  expect(await chosenBy("p-keep")).toEqual(["g-1", "g-3"]);

  expect(await choose("g-2", true, "g-1")).toBe("chosen");
  expect(await chosenBy("p-keep")).toEqual(["g-2", "g-3"]);
});

it("refuses another Player's Badge and a taken-back one", async () => {
  given("g-1", "p-dupe", "honour_founders", null);
  given("g-2", "p-keep", "honour_good_sport", HARBOUR);
  markTakenBack("g-2");

  expect(await choose("g-1", true)).toBe("not_found");
  expect(await choose("g-2", true)).toBe("not_found");
  expect(await choose("g-missing", false)).toBe("not_found");
  expect(fake.db.givenBadge.every((g) => !g.chosenAt)).toBe(true);
});

it("frees a place when a chosen Badge is taken back, so the next choice needs no swap", async () => {
  given("g-1", "p-keep", "honour_founders", null);
  given("g-2", "p-keep", "honour_club_champion", HARBOUR);
  given("g-3", "p-keep", "honour_good_sport", HARBOUR);
  markChosen("g-1", "2026-12-20");
  markChosen("g-2", "2026-12-21");
  markTakenBack("g-2");

  expect(await choose("g-3", true)).toBe("chosen");
  expect(await chosenBy("p-keep")).toEqual(["g-1", "g-3"]);
});

it("keeps the kept Player's choices through a merge, and clears the merged Player's", async () => {
  given("g-keep-1", "p-keep", "honour_founders", null);
  given("g-keep-2", "p-keep", "honour_club_champion", HARBOUR);
  given("g-dupe-1", "p-dupe", "honour_good_sport", HARBOUR);
  given("g-dupe-2", "p-dupe", "honour_most_improved", RIVER);
  markChosen("g-keep-1", "2026-12-20");
  markChosen("g-keep-2", "2026-12-21");
  markChosen("g-dupe-1", "2026-12-19");
  markChosen("g-dupe-2", "2026-12-18");

  expect(await mergePlayers("p-keep", "p-dupe")).toMatchObject({ ok: true });

  expect(await chosenBy("p-keep")).toEqual(["g-keep-1", "g-keep-2"]);
  expect(await names(HARBOUR, "p-keep")).toEqual(["Founders", "Club Champion", "Good Sport"]);
});
