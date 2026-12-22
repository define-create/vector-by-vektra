/**
 * Reads a typed round into draft Matches for the review (spec #15), with the
 * rules Vector has always used for a typed Match (lib/import/parse-match.ts):
 * two names, "beat" or "lost to", two names, the score. One Match per line, or
 * several on a line, each ending with its score. Pure: no network, no database.
 */

import type { DraftPlayer } from "@/lib/enter/draft";
import type { LastPlayed, ReadMatch, ReadName } from "@/lib/enter/review";
import { parseMatchText, VERB_RE } from "@/lib/import/parse-match";
import { nameKey, normaliseName } from "@/lib/name-key";

const MAX_GUESSES = 3;
const MAX_SCORE = 99;

/** A Match as typed: Team 1's two names, then Team 2's. */
export interface TypedMatch {
  names: [string, string, string, string];
  scores: ReadMatch["scores"];
}
export type ReadRound = { ok: true; matches: TypedMatch[] } | { ok: false; error: string };

/** What may stand between two Matches on a line: punctuation, a "#tag", "and", "then". */
const BETWEEN = /^(?:[\s,;.]|#\S+|(?:and|then)\b)+/i;

/** The Matches typed on one line, each up to and including its score. */
function matchesOn(line: string): string[] {
  const parts: string[] = [];
  let from = 0;
  for (const score of line.matchAll(/\d+-\d+/g)) {
    const end = score.index + score[0].length;
    parts.push(line.slice(from, end));
    from = end;
  }
  // After the last score, a remark is left out, but never a Match without a score.
  const rest = line.slice(from);
  if (parts.length === 0 || VERB_RE.test(rest)) parts.push(rest);
  return parts.map((part) => part.replace(BETWEEN, ""));
}

const name = (raw: string) => normaliseName(raw.replace(/[\s,:;]+$/, ""));

/** Reads every Match, or says what's wrong with the first line that can't be read. */
export function readRound(text: string): ReadRound {
  const lines = text.split(/\r?\n/);
  const matches: TypedMatch[] = [];
  for (const [i, line] of lines.entries()) {
    if (!line.trim()) continue;
    for (const part of matchesOn(line)) {
      const parsed = parseMatchText(part);
      if (!parsed.ok) {
        const error = /^\d+-\d+$/.test(part) ? "Each score is its own Match — type the names again for it." : parsed.error;
        return { ok: false, error: text.trim().includes("\n") ? `Line ${i + 1}: ${error}` : error };
      }
      const { team1, team2, outcome, game } = parsed.match;
      // The verb says who won, so "lost to … 11-7" gives the 11 to the other Team.
      const [low, high] = [game.team1Score, game.team2Score].sort((a, b) => a - b).map((n) => (n > MAX_SCORE ? null : n));
      matches.push({
        names: [name(team1[0]), name(team1[1]), name(team2[0]), name(team2[1])],
        scores: outcome === "win" ? [high!, low!] : [low!, high!],
      });
    }
  }
  return { ok: true, matches };
}

/** Words for the Recorder. */
export const isMe = (written: string) => /^(?:me|i|myself)$/i.test(written);

/** A Player of the Club with exactly a typed name, who isn't among the people the Recorder knows. */
export interface OutsidePlayer {
  player: DraftPlayer;
  id: string;
  lastPlayed: LastPlayed | null;
}

/**
 * Who a typed name is. `people` are the Recorder, the Roster and recent
 * Players; `sameName` are other Players of the Club with exactly this name.
 * A full name, or a first name only one of the people has, is that Player. A
 * name that fits several is left for the Recorder to choose, and so is one
 * that only Players outside the people have: they're offered, with a new
 * Player, since the same name may be someone else.
 */
export function whoIs(written: string, people: DraftPlayer[], sameName: OutsidePlayer[]): ReadName {
  const key = nameKey(written);
  const me = people.find((p) => p.kind === "me");
  if (me && isMe(written)) return { written, player: me, unsure: false, guesses: [] };

  const exact = people.filter((p) => nameKey(p.name) === key);
  const fits = exact.length > 0 ? exact : people.filter((p) => nameKey(p.name).startsWith(`${key} `));
  if (exact.length === 0 && sameName.length > 0) {
    const guesses = [...sameName.map((o) => o.player), ...fits].slice(0, MAX_GUESSES);
    const outside = Object.fromEntries(sameName.map((o) => [o.id, o.lastPlayed]));
    return { written, player: null, unsure: true, guesses, outside };
  }
  if (fits.length === 1) return { written, player: fits[0]!, unsure: false, guesses: [] };
  return { written, player: null, unsure: fits.length > 0, guesses: fits.slice(0, MAX_GUESSES) };
}
