/**
 * The screens read one Club at a time (#79): every read of Matches, or of
 * what hangs off a Match, is limited to the Club the source was made for. A
 * Player's Rating is still one Rating across Clubs, so reading a Player's
 * Ratings over time isn't limited. Every name is made up.
 */

type Call = { model: string; method: string; args: { where?: Record<string, unknown> } };
const calls: Call[] = [];

const answer = (model: string, method: string) => {
  if (method === "aggregate") return { _count: { _all: 0 }, _avg: {}, _min: {}, _max: {} };
  if (method === "findMany") return model === "matchParticipant" ? [{ matchId: "m1" }] : [];
  if (model === "user") return { player: { id: "p-me" } };
  return null;
};

jest.mock("@/lib/db", () => ({
  prisma: new Proxy(
    {},
    {
      get: (_, model: string) =>
        new Proxy(
          {},
          {
            get: (__, method: string) => async (args: Call["args"]) => {
              calls.push({ model, method, args });
              return answer(model, method);
            },
          },
        ),
    },
  ),
}));

import { databaseSourceFor } from "./database";
import type { ScreenSource } from "./source";

const CLUB = "club-harbour";
const source = databaseSourceFor(CLUB);
const day = new Date("2026-12-20T12:00:00Z");

// Every method, with arguments that reach its reads.
const everyRead: Record<keyof ScreenSource, () => Promise<unknown>> = {
  clubName: () => source.clubName(CLUB),
  taggedMatches: () => source.taggedMatches("p-me"),
  taggedMatchesRecordedBy: () => source.taggedMatchesRecordedBy("user-1"),
  searchPlayers: () => source.searchPlayers({ query: "Ro", unclaimedOnly: false }),
  searchPlayersWithStats: () => source.searchPlayersWithStats({ query: "Ro", unclaimedOnly: false }),
  playedWithAccount: () => source.playedWithAccount("user-1", ["p-2"]),
  eventMatches: () => source.eventMatches("Harbour Ladder"),
  playerRatings: () => source.playerRatings(["p-2"]),
  badgesShown: () => source.badgesShown(["p-2"]),
  recentClubMatches: () => source.recentClubMatches(CLUB, 5),
  latestClubEvent: () => source.latestClubEvent(CLUB),
  playerOfAccount: () => source.playerOfAccount("user-1"),
  trajectoryMatches: async () => {
    await source.trajectoryMatches("p-me", { lastMatches: 10 });
    await source.trajectoryMatches("p-me", { since: day });
  },
  ratingsAfter: () => source.ratingsAfter("p-me", ["m1"]),
  accountSummary: () => source.accountSummary("user-1"),
  homeMatches: () => source.homeMatches("p-me", { from: day, tag: "Harbour Ladder" }),
  homeSnapshots: () => source.homeSnapshots("p-me", { from: day, tag: "Harbour Ladder" }),
  matchesRecordedSince: () => source.matchesRecordedSince("user-1", day),
  recentMatchesWithRatings: () => source.recentMatchesWithRatings("p-me"),
  communityStats: () => source.communityStats(),
  players: () => source.players(["p-2"]),
  projectionSnapshots: () => source.projectionSnapshots("p-me"),
  recentMatchesWithPlayers: () => source.recentMatchesWithPlayers("p-me"),
  projectionMatches: () => source.projectionMatches("p-me"),
  disputedMatchIds: () => source.disputedMatchIds("user-1"),
};

// A read of a Player's Ratings over time, which is one Rating across Clubs,
// or of rows found by Match ids that an earlier read in the Club gave.
const ACROSS_CLUBS = new Set(["projectionSnapshots", "ratingsAfter", "playedWithAccount:second"]);

const MATCH_ROWS = new Set(["match", "matchParticipant", "ratingSnapshot"]);

function limitedToClub(call: Call): boolean {
  const where = call.args?.where ?? {};
  if (call.model === "match") return where.clubId === CLUB;
  return (where.match as { clubId?: string } | undefined)?.clubId === CLUB;
}

it.each(Object.keys(everyRead) as (keyof ScreenSource)[])("%s reads Matches only in the Club", async (name) => {
  calls.length = 0;
  await everyRead[name]();
  const matchReads = calls.filter((c) => MATCH_ROWS.has(c.model));
  matchReads.forEach((call, i) => {
    const label = i === 1 && name === "playedWithAccount" ? "playedWithAccount:second" : name;
    if (ACROSS_CLUBS.has(label)) return;
    expect({ read: `${call.model}.${call.method}`, limited: limitedToClub(call) }).toEqual({
      read: `${call.model}.${call.method}`,
      limited: true,
    });
  });
});

it("counts the Club's current Members for its stats", async () => {
  calls.length = 0;
  expect(await source.communityStats()).toBeNull();
  expect(calls[0]!.args.where).toEqual({
    deletedAt: null,
    clubMemberships: { some: { clubId: CLUB, leftAt: null } },
  });
});
