/** The Stats tabs, in order, for the app's Stats and the Demo's (#118, #132). */
export const STATS_TABS = [
  { value: "stats", label: "Match Stats" },
  { value: "matchup", label: "Matchup" },
  { value: "events", label: "Events" },
] as const;

export type StatsTab = (typeof STATS_TABS)[number]["value"];

type Params = Record<string, string | string[] | undefined>;

/** Stats opened on its Events tab, as Home's See it opens it (#142). */
export const STATS_EVENTS_HREF = "/stats?tab=events";

/**
 * The tab Stats opens on: Matchup when a link names Players for it, Events when it asks for that
 * tab, as Home's See it does (#142), and Match Stats otherwise.
 */
export function openingStatsTab(params: Params): StatsTab {
  const named = (key: string) => typeof params[key] === "string" && params[key] !== "";
  if (["player2", "player3", "player4"].some(named)) return "matchup";
  if (params.tab === "events") return "events";
  return "stats";
}
