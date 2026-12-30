import type { MetricInfo } from "@/lib/explanations";
import type { StatusTone } from "@/components/StatusTag";

/** Home's two ⓘ (#139): the Rating, and the three Key Drivers in one sheet. */
export const METRIC_INFO = {
  rating: {
    label: "Rating",
    body: "Your Rating estimates how strongly you play, from every Match you've played. Everyone starts at 1000. Beating stronger Players raises it more, and losing to weaker ones lowers it more.",
    note: "One Rating across all your Clubs.",
  },
  keyDrivers: {
    label: "Key Drivers",
    rows: [
      { name: "Win Rate", body: "The share of your Matches you won. Over 50% means you win more than you lose." },
      { name: "Form", body: "Whether your recent results build on each other. Strong, Steady or Fading." },
      { name: "Stability", body: "How far your results run ahead of what your Rating expects. Above 0, your Rating is likely to rise." },
    ],
  },
} as const satisfies Record<string, MetricInfo>;

/** Within this many points of the Club average, a Rating is near it. */
/**
 * Where a Rating stands against its Club's average, as the words and kind of its status tag:
 * how far above or below, as "+23 Above Club average" or "−12 Below Club average".
 */
export function clubAverageStanding(rating: number, average: number): { words: string; tone: StatusTone } {
  // Rounded as a distance, so half a point above and below count the same.
  const gap = Math.round(Math.abs(rating - average));
  if (gap === 0) return { words: "Level with Club average", tone: "plain" };
  return rating > average
    ? { words: `+${gap} Above Club average`, tone: "good" }
    : { words: `\u2212${gap} Below Club average`, tone: "plain" };
}

/**
 * How far the Rating moved over the last 10 Matches: the Rating after the newest less the Rating
 * after the 11th newest, or after the oldest when there are fewer. Null before a second Match.
 */
export function lastTenChange(history: readonly { rating: number }[]): number | null {
  if (history.length < 2) return null;
  const newest = history[history.length - 1]!.rating;
  const before = history[Math.max(0, history.length - 11)]!.rating;
  return Math.round(newest - before);
}


export function pct(value: number | null, decimals = 0): string {
  if (value === null) return "—";
  return `${(value * 100).toFixed(decimals)}%`;
}

export function signedFixed(value: number | null, decimals = 1): string {
  if (value === null) return "—";
  const sign = value >= 0 ? "+" : "\u2212";
  return `${sign}${Math.abs(value).toFixed(decimals)}`;
}

export function ciToFormState(ci: number | null): { label: string; colorClass: string } {
  if (ci === null) return { label: "—", colorClass: "text-meta" };
  if (ci > 20) return { label: "Strong", colorClass: "text-win" };
  if (ci < -20) return { label: "Fading", colorClass: "text-loss" };
  return { label: "Steady", colorClass: "text-sub" };
}
