import type { MetricInfo } from "@/components/command/MetricInfoSheet";

/**
 * The ⓘ explanations of words a New Player meets (#105), in plain words that
 * follow the glossary. Momentum and Expectation Gap are on the Projection card.
 */
export const TERM_INFO = {
  event: {
    label: "Event",
    body: "An Event is a named day of play, like a club night or a cup. Every Match recorded under its name counts towards its Leaderboard and Podium. Use the same name again to carry it on over more days.",
  },
  roster: {
    label: "Roster",
    body: "The Players expected or playing at an Event. They're offered first when you choose names for its Matches, and everyone you record joins it.",
  },
  projection: {
    label: "Projection",
    body: "The expected outcome of a Match between two Teams, worked out from their Ratings before it's played. It's an estimate, not a promise.",
  },
  honour: {
    label: "Honour",
    body: "A badge an Admin gives a Player, for something Vector can't measure from scores, like being a good sport. Admins choose it from Vector's list and can take it back. Some Honours have one holder in a Club at a time.",
  },
} as const satisfies Record<string, MetricInfo>;
