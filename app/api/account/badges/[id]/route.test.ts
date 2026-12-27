/**
 * @jest-environment node
 *
 * A Player chooses which 2 of their Badges show beside their name (#111):
 * the signed-in Player chooses one of their own given badges, stops showing
 * it, or swaps one of their two for it. Refused when not signed in, for
 * another Player's Badge or a taken-back one, and for a third choice without
 * a swap. The data is in memory. Every name is made up.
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
import { POST } from "./route";

const HARBOUR = "club-harbour";
const fake = fakePrisma();

const answer = (id: string, body: unknown) =>
  POST(new NextRequest(`http://localhost/api/account/badges/${id}`, { method: "POST", body: JSON.stringify(body) }), {
    params: Promise.resolve({ id }),
  });
const chosen = () => fake.db.givenBadge.filter((g) => g.chosenAt).map((g) => g.id).sort();

function given(id: string, playerId: string, badgeId: string) {
  fake.db.givenBadge.push({
    id, playerId, badgeId, clubId: HARBOUR, note: null, givenByUserId: null,
    givenAt: new Date("2026-12-20"), takenBackAt: null, takenBackByUserId: null, chosenAt: null,
  });
}

beforeEach(() => {
  Object.assign(prisma, fake.reset());
  fake.db.badge.push(...TEST_BADGES.map((b) => ({ ...b })));
  fake.db.club.push({ id: HARBOUR, name: "Harbour Paddlers" });
  fake.db.player.push(
    { id: "p-rory", userId: "u-rory", displayName: "Rory", deletedAt: null },
    { id: "p-sky", userId: "u-sky", displayName: "Sky", deletedAt: null },
  );
  given("g-founders", "p-rory", "honour_founders");
  given("g-champion", "p-rory", "honour_club_champion");
  given("g-sport", "p-rory", "honour_good_sport");
  given("g-sky", "p-sky", "honour_most_improved");
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: "u-rory" } } as never);
  jest.mocked(revalidateTag).mockClear();
});

it("chooses a Badge to show beside the Player's name, and stops showing it", async () => {
  const res = await answer("g-sport", { show: true });
  expect(res.status).toBe(200);
  expect(chosen()).toEqual(["g-sport"]);
  expect(revalidateTag).toHaveBeenCalledWith("event", "default");

  expect((await answer("g-sport", { show: false })).status).toBe(200);
  expect(chosen()).toEqual([]);
});

it("needs a swap for a third choice, and swaps in one step", async () => {
  await answer("g-founders", { show: true });
  await answer("g-champion", { show: true });

  const third = await answer("g-sport", { show: true });
  expect(third.status).toBe(409);
  expect(await third.json()).toEqual({ error: "Two Badges already show beside your name: choose one to swap out." });
  expect(chosen()).toEqual(["g-champion", "g-founders"]);

  expect((await answer("g-sport", { show: true, swapOut: "g-founders" })).status).toBe(200);
  expect(chosen()).toEqual(["g-champion", "g-sport"]);
});

it("refuses someone who isn't signed in", async () => {
  jest.mocked(getServerSession).mockResolvedValue(null);
  expect((await answer("g-sport", { show: true })).status).toBe(401);
  expect(chosen()).toEqual([]);
});

it("refuses another Player's Badge, and a taken-back one", async () => {
  expect((await answer("g-sky", { show: true })).status).toBe(404);
  fake.db.givenBadge.find((g) => g.id === "g-sport")!.takenBackAt = new Date("2026-12-22");
  expect((await answer("g-sport", { show: true })).status).toBe(404);
  expect(chosen()).toEqual([]);
});

it("refuses a swap for a Badge that isn't beside the name, and a request it can't read", async () => {
  await answer("g-founders", { show: true });
  await answer("g-champion", { show: true });

  expect((await answer("g-sport", { show: true, swapOut: "g-sport" })).status).toBe(400);
  expect((await answer("g-sport", { show: "yes" })).status).toBe(400);
  expect((await answer("g-sport", { show: true, swapOut: 7 })).status).toBe(400);
  expect(chosen()).toEqual(["g-champion", "g-founders"]);
});

it("refuses an Account with no Player", async () => {
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: "u-new" } } as never);
  expect((await answer("g-sport", { show: true })).status).toBe(404);
});
