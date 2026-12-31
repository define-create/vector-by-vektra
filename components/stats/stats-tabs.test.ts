/**
 * Which Stats tab a link opens on: Matchup for a Matchup's Players, Events from Home's See it
 * (#142), and Match Stats otherwise.
 */
import { openingStatsTab } from "./stats-tabs";

it("opens on Match Stats by default", () => {
  expect(openingStatsTab({})).toBe("stats");
});

it("opens on Events from Home's See it", () => {
  expect(openingStatsTab({ tab: "events" })).toBe("events");
});

it("opens on Matchup when Players are given for it", () => {
  expect(openingStatsTab({ player2: "p2" })).toBe("matchup");
  expect(openingStatsTab({ player3: "p3", player4: "p4" })).toBe("matchup");
});

it("ignores a tab it doesn't know", () => {
  expect(openingStatsTab({ tab: "leaderboards" })).toBe("stats");
  expect(openingStatsTab({ tab: ["events", "stats"] })).toBe("stats");
});

it("treats an empty Player as none, as it did before", () => {
  expect(openingStatsTab({ player2: "" })).toBe("stats");
});
