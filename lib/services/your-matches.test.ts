/**
 * Your Matches (#138): every Match Home's Recent Matches draws from, newest first, 30 at a time.
 * Read through a fake screen data source. Every name is made up.
 */

jest.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
jest.mock("@/lib/db", () => ({ prisma: {} }));

import { buildMatchRowsWithIds, buildYourMatches } from "./your-matches";
import type { ScreenSource } from "@/lib/screen-data/source";

const NAMES: Record<string, string> = { p1: "Riley", p2: "Casey", p3: "Morgan", p4: "Drew" };

/** Riley's Rating after their nth Match (oldest is 0), so each change is 2n − 1. */
const ratingAfter = (n: number) => 1000 + n * n;

/** Riley's nth Match (oldest is 0), on its own day, won when n is even. */
const participation = (n: number) => {
  const day = new Date(Date.UTC(2026, 6, 1) + n * 24 * 60 * 60 * 1000);
  return {
    team: 1,
    match: {
      id: `m${n}`,
      matchDate: day,
      createdAt: day,
      tag: null,
      participants: [
        ["p1", 1],
        ["p2", 1],
        ["p3", 2],
        ["p4", 2],
      ].map(([id, team]) => ({ team, playerId: id, player: { id, displayName: NAMES[id as string] } })),
      games: [{ gameOrder: 1, team1Score: n % 2 === 0 ? 11 : 6, team2Score: n % 2 === 0 ? 7 : 11 }],
      ratingSnapshots: [{ rating: ratingAfter(n) }],
    },
  };
};

/** A source where Riley has played this many Matches. */
function sourceWith(
  count: number,
  player: object | null = { id: "p1", displayName: "Riley", rating: 1100 },
  recordedToday: { id: string; createdAt: Date }[] = [],
) {
  const newestFirst = Array.from({ length: count }, (_, i) => participation(count - 1 - i));
  return {
    playerOfAccount: jest.fn().mockResolvedValue(player),
    homeMatches: jest.fn().mockResolvedValue(newestFirst),
    matchesRecordedSince: jest.fn().mockResolvedValue(recordedToday),
  } as unknown as ScreenSource;
}

it("has no Matches for an Account with no Player", async () => {
  expect(await buildYourMatches(sourceWith(0, null), "u1", 30)).toEqual({ matches: [], hasMore: false, recordedToday: [] });
});

it("gives the newest Matches first, as many as are shown, and says whether there are more", async () => {
  const source = sourceWith(65);

  const first = await buildYourMatches(source, "u1", 30);
  expect(first.matches).toHaveLength(30);
  expect(first.matches[0]).toMatchObject({ id: "m64", outcome: "win", partnerName: "Casey", opponentNames: ["Morgan", "Drew"], score: "11–7" });
  expect(first.matches[29]!.id).toBe("m35");
  expect(first.hasMore).toBe(true);

  expect((await buildYourMatches(source, "u1", 60)).hasMore).toBe(true);

  const all = await buildYourMatches(source, "u1", 90);
  expect(all.matches).toHaveLength(65);
  expect(all.matches[64]!.id).toBe("m0");
  expect(all.hasMore).toBe(false);
});

it("stops at the most it will show, so Show more goes rather than asking for more forever", async () => {
  const most = await buildYourMatches(sourceWith(3005), "u1", 3030);
  expect(most.matches).toHaveLength(3000);
  expect(most.hasMore).toBe(false);
});

it("keeps each Match's Rating change right at the end of a page, and older than Home's 20", async () => {
  const { matches } = await buildYourMatches(sourceWith(65), "u1", 30);
  // m35 is the last shown; its change comes from m34, which isn't shown yet: 35² − 34² = 69.
  expect(matches[29]).toMatchObject({ id: "m35", ratingDelta: 69 });
  expect(matches[0]).toMatchObject({ id: "m64", ratingDelta: 127 });

  const all = await buildYourMatches(sourceWith(65), "u1", 90);
  // The first Match has nothing before it.
  expect(all.matches[64]).toMatchObject({ id: "m0", ratingDelta: null });
});

it("gives the Matches the Account recorded today, each with when its window closes at midnight (#140)", async () => {
  // 3pm in New York on Dec 30: the window closes at midnight there, 05:00 UTC on Dec 31.
  const source = sourceWith(3, undefined, [{ id: "m2", createdAt: new Date("2026-12-30T20:00:00Z") }]);
  const { recordedToday } = await buildYourMatches(source, "u1", 30);
  expect(recordedToday).toEqual([{ id: "m2", expiresAt: "2026-12-31T05:00:00.000Z" }]);
});

it("gives the rows for chosen Matches, older than Home's 20, with the same change as everywhere (#140)", async () => {
  const rows = await buildMatchRowsWithIds(sourceWith(65), "u1", ["m3", "m40", "gone"]);
  // Newest first; m3's change is 3² − 2² = 5. A Match they didn't play in has no row.
  expect(rows.map((m) => [m.id, m.ratingDelta])).toEqual([
    ["m40", 79],
    ["m3", 5],
  ]);
});
