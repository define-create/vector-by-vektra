/**
 * A word or number and its plain explanation, shown in an ⓘ info sheet: a few short sentences,
 * with a note under them, or a row each for several words explained together.
 */
export type MetricInfo =
  | {
      label: string;
      /** The explanation, in a few short sentences. */
      body: string;
      /** A short note under it, in Caption. */
      note?: string;
    }
  | {
      label: string;
      /** One row each for several words explained together, such as the Key Drivers. */
      rows: readonly { readonly name: string; readonly body: string }[];
    };

/**
 * The ⓘ explanations of words a New Player meets (#105), in plain words that
 * follow the glossary.
 */
export const TERM_INFO = {
  event: {
    label: "Event",
    body: "An Event is a named occasion of play, like a Club night or a cup, over one day or several. Every Match recorded under its name counts towards its Leaderboard and Podium.",
  },
  roster: {
    label: "Roster",
    body: "The Players expected or playing at an Event. They're offered first when you choose names for its Matches, and everyone you record joins it.",
  },
  projection: {
    label: "Projection",
    body: "The expected outcome of a Match between two Teams, worked out from their Ratings before it's played. It's an estimate, not a promise.",
  },
  momentum: {
    label: "Momentum",
    body: "Which Team's Ratings have been rising or falling lately. ↑↑ Hot or ↑ Rising means your Team has been gaining ground; → Steady means neither has; ↓ Fading or ↓↓ Cold means the other Team has. The number in brackets is the score behind it, usually between −30 and +30.",
  },
  expectationGap: {
    label: "Expectation Gap",
    body: "How far your Team has beaten, or fallen short of, its expected results when these Teams have played each other before. Above zero means better than expected; below zero, worse. It's usually between −15 and +15, and shown faded until there are 3 such Matches, as fewer don't say much.",
  },
  badge: {
    label: "Badge",
    body: "A Badge is a mark shown with a Player's name, each with its own drawing. An Honour is one an Admin gives, for something Vector can't measure from scores, like being a good sport; Admins choose it from Vector's list and can take it back. Some Honours have one holder in a Club at a time. Achievements, earned by what you do in your Matches, are coming later. Beside your name, at most two of your Badges show: the two you choose here, or else the first two in Vector's list. Tap them to see them all.",
  },
} as const satisfies Record<string, MetricInfo>;
