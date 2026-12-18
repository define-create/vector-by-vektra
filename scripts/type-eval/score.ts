/**
 * Scoring the Type accuracy eval (#43): what each text means compared with what
 * was read from it. Pure: nothing here calls the model.
 *
 * The bar (spec #15, "Testing Decisions"):
 * - at least 90% of Matches need no change;
 * - at most 1 name in 100 is wrong without being flagged.
 *
 * A name the text leaves open (which Chris?) can't be read as a Player, so
 * there "no change" means it was flagged with the right people to choose from.
 * A Match that was missed, or one that isn't in the text, counts as needing a
 * change. Every doubt counts against the model.
 */

import type { DraftPlayer } from "@/lib/enter/draft";
import type { ReadMatch, ReadName } from "@/lib/enter/review";
import { nameKey } from "@/lib/name-key";
import type { Person } from "@/lib/reading/check-reply";

export const MIN_UNCHANGED = 0.9;
export const MAX_WRONG_NAMES = 0.01;

/** The people sent with each text, numbered as lib/services/people-to-read.ts does. */
export function clubPeople(club: string[]): Person[] {
  return club.map((name, i) =>
    i === 0
      ? { key: "me", player: { kind: "me", name } }
      : { key: String(i), player: { kind: "player", id: name, name } },
  );
}

// ---------------------------------------------------------------------------
// What a text means
// ---------------------------------------------------------------------------

export type ExpectedName =
  | { kind: "player"; name: string }
  /** It fits several Players: it must be flagged, with all of them offered. */
  | { kind: "ask"; among: string[] }
  | { kind: "new"; name: string }
  | { kind: "nobody" };

export interface ExpectedMatch {
  text: string;
  teams: [ExpectedTeam, ExpectedTeam];
}
interface ExpectedTeam {
  names: [ExpectedName, ExpectedName];
  score: number | null;
}

/** Listed Players with this full name, or whose name starts with these words. */
function listed(ref: string, club: string[]): string[] {
  const key = nameKey(ref);
  const exact = club.filter((n) => nameKey(n) === key);
  return exact.length > 0 ? exact : club.filter((n) => nameKey(n).startsWith(`${key} `));
}

function only(ref: string, club: string[]): string {
  const found = listed(ref, club);
  if (found.length !== 1) throw new Error(`“${ref}” fits ${found.length} listed Players`);
  return found[0]!;
}

function parseName(raw: string, club: string[]): ExpectedName {
  if (raw === "_") return { kind: "nobody" };
  if (raw === "me") return { kind: "player", name: club[0]! };
  if (raw.startsWith("+")) {
    const name = raw.slice(1);
    if (listed(name, club).length > 0) throw new Error(`“${name}” is a listed Player`);
    return { kind: "new", name };
  }
  const open = /^(.+)\?(?:\((.+)\))?$/.exec(raw);
  if (!open) return { kind: "player", name: only(raw, club) };
  const among = open[2] ? open[2].split("|").map((ref) => only(ref, club)) : listed(open[1]!, club);
  if (among.length < 2) throw new Error(`“${raw}” must fit several listed Players`);
  return { kind: "ask", among };
}

/** Reads one expected Match, as written in entries.ts. */
export function parseExpected(text: string, club: string[]): ExpectedMatch {
  const parts = /^(.+) & (.+) (\d+|\?)-(\d+|\?) (.+) & (.+)$/.exec(text);
  if (!parts) throw new Error(`Can't read the expected Match “${text}”`);
  const [, a, b, scoreA, scoreB, c, d] = parts as unknown as string[];
  const name = (raw: string | undefined) => parseName(raw!, club);
  const score = (raw: string | undefined) => (raw === "?" ? null : Number(raw));
  return {
    text,
    teams: [
      { names: [name(a), name(b)], score: score(scoreA) },
      { names: [name(c), name(d)], score: score(scoreB) },
    ],
  };
}

// ---------------------------------------------------------------------------
// Comparing
// ---------------------------------------------------------------------------

const nameOf = (p: DraftPlayer) => p.name;

/** "wrong" is a name that could be saved by mistake; "change" costs the Recorder more than it should. */
type Verdict = "right" | "change" | "wrong";

function judge(expected: ExpectedName, read: ReadName): Verdict {
  if (read.player) return expected.kind === "player" && expected.name === nameOf(read.player) ? "right" : "wrong";
  const offered = read.guesses.map(nameOf);
  switch (expected.kind) {
    case "player":
      return "change";
    case "ask":
      return expected.among.every((name) => offered.includes(name)) ? "right" : "change";
    case "new": // said to be new, under the name as written
      return !read.unsure && nameKey(read.written) === nameKey(expected.name) ? "right" : "change";
    case "nobody":
      return "right";
  }
}

interface Comparison {
  /** Names and scores that aren't as they should be. */
  changes: number;
  wrongNames: number;
}

/** Compares a Match with what was read, whichever way round its Teams and names are. */
export function compare(expected: ExpectedMatch, read: ReadMatch): Comparison {
  const team = (want: ExpectedTeam, side: 0 | 1): Comparison => {
    const [a, b] = [read.names[side * 2]!, read.names[side * 2 + 1]!];
    const orders = [[a, b], [b, a]].map(([x, y]) => [judge(want.names[0], x!), judge(want.names[1], y!)]);
    return best(
      orders.map((verdicts) => ({
        changes: verdicts.filter((v) => v !== "right").length + (want.score === read.scores[side] ? 0 : 1),
        wrongNames: verdicts.filter((v) => v === "wrong").length,
      })),
    );
  };
  const [one, two] = expected.teams;
  return best([add(team(one, 0), team(two, 1)), add(team(one, 1), team(two, 0))]);
}

const add = (a: Comparison, b: Comparison): Comparison => ({
  changes: a.changes + b.changes,
  wrongNames: a.wrongNames + b.wrongNames,
});
const best = (all: Comparison[]) =>
  all.reduce((a, b) => (b.changes < a.changes || (b.changes === a.changes && b.wrongNames < a.wrongNames) ? b : a));

// ---------------------------------------------------------------------------
// Scoring an entry, then all of them
// ---------------------------------------------------------------------------

export interface ScoredMatch {
  /** Null for a Match that isn't in the text. */
  expected: ExpectedMatch | null;
  /** Null for a Match that was missed. */
  read: ReadMatch | null;
  unchanged: boolean;
  /** It could be submitted as it was read, without a tap. */
  ready: boolean;
  wrongNames: number;
  /** The names counted: those in the text, or those read into a Match that isn't there. */
  names: number;
}

const filled = (read: ReadMatch) => read.names.filter((n) => n.player).length;

function scored(expected: ExpectedMatch, read: ReadMatch | null): ScoredMatch {
  const named = expected.teams.flatMap((t) => t.names).filter((n) => n.kind !== "nobody").length;
  if (!read) return { expected, read, unchanged: false, ready: false, wrongNames: 0, names: named };
  const { changes, wrongNames } = compare(expected, read);
  const unchanged = changes === 0;
  const [a, b] = read.scores;
  const ready = unchanged && filled(read) === 4 && a !== null && b !== null && a !== b;
  return { expected, read, unchanged, ready, wrongNames, names: named };
}

/** Everyone in a Match that isn't in the text counts as a wrong name. */
const invented = (read: ReadMatch): ScoredMatch => ({
  expected: null,
  read,
  unchanged: false,
  ready: false,
  wrongNames: filled(read),
  names: filled(read),
});

/**
 * Pairs the expected Matches with those read, in order, so that the fewest
 * things differ. One missing or too many doesn't shift the rest.
 */
export function scoreEntry(expected: ExpectedMatch[], read: ReadMatch[]): ScoredMatch[] {
  const MISSED = 7; // as bad as a Match with nothing right: 4 names, 2 scores and the Match itself
  type Path = { cost: number; matches: ScoredMatch[] };
  const memo = new Map<string, Path>();
  const from = (i: number, j: number): Path => {
    if (i === expected.length && j === read.length) return { cost: 0, matches: [] };
    const key = `${i},${j}`;
    const known = memo.get(key);
    if (known) return known;
    const options: Path[] = [];
    const step = (cost: number, match: ScoredMatch, rest: Path) =>
      options.push({ cost: cost + rest.cost, matches: [match, ...rest.matches] });
    if (i < expected.length && j < read.length) {
      step(compare(expected[i]!, read[j]!).changes, scored(expected[i]!, read[j]!), from(i + 1, j + 1));
    }
    if (i < expected.length) step(MISSED, scored(expected[i]!, null), from(i + 1, j));
    if (j < read.length) step(MISSED, invented(read[j]!), from(i, j + 1));
    const path = options.reduce((a, b) => (b.cost < a.cost ? b : a));
    memo.set(key, path);
    return path;
  };
  return from(0, 0).matches;
}

export interface Summary {
  matches: number;
  unchanged: number;
  ready: number;
  names: number;
  wrongNames: number;
  passed: boolean;
}

export function summarise(matches: ScoredMatch[]): Summary {
  const count = (test: (m: ScoredMatch) => boolean) => matches.filter(test).length;
  const total = (of: (m: ScoredMatch) => number) => matches.reduce((sum, m) => sum + of(m), 0);
  const unchanged = count((m) => m.unchanged);
  const names = total((m) => m.names);
  const wrongNames = total((m) => m.wrongNames);
  return {
    matches: matches.length,
    unchanged,
    ready: count((m) => m.ready),
    names,
    wrongNames,
    passed: matches.length > 0 && unchanged >= MIN_UNCHANGED * matches.length && wrongNames <= MAX_WRONG_NAMES * names,
  };
}

/** What was read, written much like an expected Match. "?" marks a flagged name, with its guesses. */
export function readText(read: ReadMatch): string {
  const name = (n: ReadName) => {
    if (n.player) return nameOf(n.player);
    if (!n.written) return "_";
    return n.unsure || n.guesses.length > 0 ? `“${n.written}”?(${n.guesses.map(nameOf).join("|")})` : `+${n.written}`;
  };
  const [a, b, c, d] = read.names.map(name);
  const [x, y] = read.scores.map((s) => s ?? "?");
  return `${a} & ${b} ${x}-${y} ${c} & ${d}`;
}
