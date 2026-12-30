/** The Stats tabs, in order, for the app's Stats and the Demo's (#118, #132). */
export const STATS_TABS = [
  { value: "stats", label: "Match Stats" },
  { value: "matchup", label: "Matchup" },
  { value: "events", label: "Events" },
] as const;

export type StatsTab = (typeof STATS_TABS)[number]["value"];
