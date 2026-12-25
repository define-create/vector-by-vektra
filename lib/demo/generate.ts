// The demo's invented Club (#74): about 30 Players and about 300 Matches over
// 6 months, with a few Events and their Rosters. It's deterministic (a fixed
// seed, no clock, no database) and uses the real rating engine, so the demo's
// screens show what a real Club looks like after months of play.
//
// scripts/demo/generate.ts writes the result to demo-data.json, which the demo
// reads. A test checks that the file matches this function's output.

import {
  computeRatingConfidence,
  computeRatingVolatility,
  replayAllMatches,
  type MatchRecord,
} from "@/lib/rating-engine";

/** Invented names. None of them is anyone's real Account. */
export const DEMO_NAMES = [
  "Rowan Pike", "Juniper Hale", "Ellis Marsh", "Sasha Quill", "Theo Brandt",
  "Marlow Finch", "Imani Cole", "Nico Varga", "Priya Lund", "Callum Reyes",
  "Wren Okafor", "Dario Stone", "Hazel Kimura", "Tobias Ferro", "Leona Grey",
  "Felix Amari", "Noor Haddad", "Iris Calloway", "Mateo Lind", "Ruby Ashcroft",
  "Kai Delmar", "Signe Tovar", "Omar Bellweather", "Tess Margolin", "Ansel Brooke",
  "Lumi Sato", "Gideon Park", "Fern Whitlow", "Rafael Ostrom", "Bea Lockhart",
] as const;

export interface DemoPlayer {
  id: string;
  displayName: string;
  rating: number;
  ratingConfidence: number;
  ratingVolatility: number;
  winPct: number | null;
  createdAt: string;
}

export interface DemoMatch {
  id: string;
  matchDate: string;
  createdAt: string;
  tag: string | null;
  team1: [string, string];
  team2: [string, string];
  games: { team1Score: number; team2Score: number }[];
}

export interface DemoSnapshot {
  playerId: string;
  matchId: string;
  matchDate: string;
  rating: number;
  effectiveK: number;
  expectedScore: number;
}

export interface DemoEvent {
  name: string;
  date: string;
  roster: string[];
}

export interface DemoData {
  club: { id: string; name: string; timeZone: string };
  /** The Player whose Home the demo shows. */
  viewerId: string;
  players: DemoPlayer[];
  matches: DemoMatch[];
  snapshots: DemoSnapshot[];
  events: DemoEvent[];
  communityStats: { avgRating: number; minRating: number; maxRating: number; totalCount: number };
}

export const DEMO_CLUB_ID = "demo-club";
export const DEMO_RUN_ID = "demo-run";

const SEED = 20261225;
const WEEKS = 26;
const DAY = 24 * 60 * 60 * 1000;
// The first session. The demo moves every date forward by whole weeks when it
// reads the file, so the latest Match is always recent.
const FIRST_TUESDAY = Date.UTC(2026, 0, 6, 23, 0);

const EVENT_WEEKS = new Map([
  [3, "Ladder Night"],
  [8, "Spring Shootout"],
  [13, "Doubles Cup"],
  [18, "Club Classic"],
  [23, "Club Championship"],
]);

/** A small seeded random number generator (mulberry32). */
function random(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const round = (n: number, places = 6) => Number(n.toFixed(places));

export function generateDemo(): DemoData {
  const rand = random(SEED);
  const pick = <T>(items: readonly T[]): T => items[Math.floor(rand() * items.length)]!;
  const shuffle = <T>(items: T[]): T[] => {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [out[i], out[j]] = [out[j]!, out[i]!];
    }
    return out;
  };

  // Each Player has a hidden skill and how often they come.
  const people = DEMO_NAMES.map((displayName, i) => ({
    id: `demo-p${String(i + 1).padStart(2, "0")}`,
    displayName,
    skill: (rand() + rand() + rand() - 1.5) * 1.6,
    // The first name is the viewer, who comes to almost every session.
    attendance: i === 0 ? 0.9 : 0.25 + rand() * 0.55,
    // Some join a few weeks in.
    firstWeek: i < 20 ? 0 : 2 + Math.floor(rand() * 10),
  }));
  const skillOf = new Map(people.map((p) => [p.id, p.skill]));

  const matches: DemoMatch[] = [];
  const events: DemoEvent[] = [];

  for (let week = 0; week < WEEKS; week++) {
    for (const [dayOffset, isSaturday] of [[0, false], [4, true]] as const) {
      const sessionStart = FIRST_TUESDAY + (week * 7 + dayOffset) * DAY;
      const eventName = isSaturday ? EVENT_WEEKS.get(week) ?? null : null;

      let attendees = people.filter((p) => week >= p.firstWeek && rand() < p.attendance).map((p) => p.id);
      if (attendees.length < 8) {
        const others = shuffle(people.filter((p) => week >= p.firstWeek && !attendees.includes(p.id)).map((p) => p.id));
        attendees = [...attendees, ...others.slice(0, 8 - attendees.length)];
      }
      attendees = attendees.slice(0, eventName ? 16 : 12);
      if (eventName) events.push({ name: eventName, date: new Date(sessionStart).toISOString(), roster: [...attendees] });

      const played = new Map(attendees.map((id) => [id, 0]));
      const count = eventName ? 7 + Math.floor(rand() * 3) : 5 + Math.floor(rand() * 3);
      for (let n = 0; n < count; n++) {
        // Those who've played least this session go on next.
        const four = shuffle(attendees)
          .sort((a, b) => played.get(a)! - played.get(b)!)
          .slice(0, 4);
        for (const id of four) played.set(id, played.get(id)! + 1);
        const [a, b, c, d] = shuffle(four) as [string, string, string, string];

        const edge = (skillOf.get(a)! + skillOf.get(b)! - skillOf.get(c)! - skillOf.get(d)!) / 2;
        const team1Chance = 1 / (1 + Math.exp(-edge * 1.4));
        const bestOfThree = eventName !== null && rand() < 0.4;
        const games: DemoMatch["games"] = [];
        let wins1 = 0;
        let wins2 = 0;
        while (wins1 < (bestOfThree ? 2 : 1) && wins2 < (bestOfThree ? 2 : 1)) {
          const team1Wins = rand() < team1Chance;
          const close = rand() < 0.2;
          const winner = close ? 12 + Math.floor(rand() * 2) : 11;
          const loser = close ? winner - 2 : pick([2, 3, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9]);
          games.push(team1Wins ? { team1Score: winner, team2Score: loser } : { team1Score: loser, team2Score: winner });
          if (team1Wins) wins1++;
          else wins2++;
        }

        const when = sessionStart + n * 20 * 60 * 1000;
        matches.push({
          id: `demo-m${String(matches.length + 1).padStart(3, "0")}`,
          matchDate: new Date(when).toISOString(),
          createdAt: new Date(when + 15 * 60 * 1000).toISOString(),
          tag: eventName,
          team1: [a, b],
          team2: [c, d],
          games,
        });
      }
    }
  }

  // The real rating engine, as recompute runs it.
  const records: MatchRecord[] = matches.map((m) => {
    const team1Games = m.games.filter((g) => g.team1Score > g.team2Score).length;
    return {
      matchId: m.id,
      matchDate: new Date(m.matchDate),
      createdAt: new Date(m.createdAt),
      team1PlayerIds: [...m.team1],
      team2PlayerIds: [...m.team2],
      team1Won: team1Games > m.games.length - team1Games,
      games: m.games,
    };
  });
  const { snapshots, finalRatings } = replayAllMatches(records, DEMO_RUN_ID);
  const lastMatch = new Date(matches[matches.length - 1]!.matchDate);
  const measuredAt = new Date(lastMatch.getTime() + DAY);

  const players: DemoPlayer[] = people.map((p) => {
    const mine = records.filter((r) => r.team1PlayerIds.includes(p.id) || r.team2PlayerIds.includes(p.id));
    const wins = mine.filter((r) => r.team1PlayerIds.includes(p.id) === r.team1Won).length;
    return {
      id: p.id,
      displayName: p.displayName,
      rating: round(finalRatings.get(p.id) ?? 1000),
      ratingConfidence: round(computeRatingConfidence(p.id, records, snapshots, measuredAt)),
      ratingVolatility: round(computeRatingVolatility(p.id, snapshots)),
      winPct: mine.length >= 3 ? round(wins / mine.length) : null,
      createdAt: new Date(FIRST_TUESDAY + (p.firstWeek * 7 - 1) * DAY).toISOString(),
    };
  });

  const ratings = players.filter((p) => finalRatings.has(p.id)).map((p) => p.rating);

  return {
    club: { id: DEMO_CLUB_ID, name: "Maple Court Club", timeZone: "America/New_York" },
    viewerId: people[0]!.id,
    players,
    matches,
    snapshots: snapshots.map((s) => ({
      playerId: s.playerId,
      matchId: s.matchId,
      matchDate: s.matchDate.toISOString(),
      rating: round(s.rating),
      effectiveK: round(s.effectiveK),
      expectedScore: round(s.expectedScore),
    })),
    events,
    communityStats: {
      avgRating: round(ratings.reduce((s, r) => s + r, 0) / ratings.length),
      minRating: Math.min(...ratings),
      maxRating: Math.max(...ratings),
      totalCount: ratings.length,
    },
  };
}
