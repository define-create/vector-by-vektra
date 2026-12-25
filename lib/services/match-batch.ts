/**
 * The request shape of POST /api/matches (a batch of Matches, spec #15
 * "Recording a batch") and its checks that need no database.
 *
 * A slot is one of:
 * - `{ playerId }`: an existing Player;
 * - `{ name, confirmed }`: a new name the Recorder confirmed;
 * - `{ me: true }`: the Recorder's own Player, which the server looks up (and
 *   creates on an Account's first Match, as recording always has).
 */

import { nameKey, normaliseName } from "@/lib/name-key";

export const MAX_BATCH_SIZE = 50;

/** An Unclaimed Player a saved batch created: the Saved screen offers their Invite (#69). */
export interface NewPlayer {
  id: string;
  displayName: string;
}

export type Slot =
  | { kind: "player"; playerId: string }
  | { kind: "name"; name: string; key: string; confirmed: boolean }
  | { kind: "me" };

export interface BatchMatch {
  team1: [Slot, Slot];
  team2: [Slot, Slot];
  /** As sent: checked per Match, so a bad score names its Match. */
  score: { team1: unknown; team2: unknown };
  keep: boolean;
}

export interface Batch {
  /** The Event's name as typed, spaces collapsed, or null for none. */
  event: string | null;
  matches: BatchMatch[];
}

export type MatchProblem =
  | "unconfirmed_new_name"
  | "player_not_found"
  | "players_not_distinct"
  | "invalid_score"
  | "tied_score"
  | "which_player";

const PROBLEM_TEXT: Record<MatchProblem, string> = {
  unconfirmed_new_name: "Confirm each new player's name",
  player_not_found: "A player in this Match wasn't found",
  players_not_distinct: "All four players in a match must be distinct",
  invalid_score: "Scores must be whole numbers of 0 or more",
  tied_score: "A Match can't end in a tie",
  which_player: "More than one Player in this Club has that name: choose one",
};

/** One Match's problem; "which_player" names the name that fits several Players (#80). */
export interface BatchProblem {
  index: number;
  problem: MatchProblem;
  name?: string;
}

/** A sentence for the Recorder, naming the Match when the batch has more than one. */
export function problemText(problem: MatchProblem, index: number, batchSize: number, name?: string): string {
  const text = problem === "which_player" && name ? `Which ${name}? ${PROBLEM_TEXT[problem]}` : PROBLEM_TEXT[problem];
  return batchSize > 1 ? `Match ${index + 1}: ${text}` : text;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function parseSlot(raw: unknown): Slot | null {
  if (!isObject(raw)) return null;
  if (raw.me === true) return { kind: "me" };
  if (typeof raw.playerId === "string" && raw.playerId) return { kind: "player", playerId: raw.playerId };
  if (typeof raw.name === "string" && normaliseName(raw.name)) {
    return { kind: "name", name: normaliseName(raw.name), key: nameKey(raw.name), confirmed: raw.confirmed === true };
  }
  return null;
}

function parseTeam(raw: unknown): [Slot, Slot] | null {
  if (!Array.isArray(raw) || raw.length !== 2) return null;
  const a = parseSlot(raw[0]);
  const b = parseSlot(raw[1]);
  return a && b ? [a, b] : null;
}

/** Reads the request body, or says what's wrong with its shape. */
export function parseBatch(raw: unknown): { ok: true; batch: Batch } | { ok: false; message: string } {
  if (!isObject(raw)) return { ok: false, message: "The request must be a JSON object" };
  if (!Array.isArray(raw.matches) || raw.matches.length === 0) {
    return { ok: false, message: "matches must list at least one Match" };
  }
  if (raw.matches.length > MAX_BATCH_SIZE) {
    return { ok: false, message: `A batch can hold at most ${MAX_BATCH_SIZE} Matches` };
  }

  const matches: BatchMatch[] = [];
  for (const [i, m] of raw.matches.entries()) {
    const team1 = isObject(m) ? parseTeam(m.team1) : null;
    const team2 = isObject(m) ? parseTeam(m.team2) : null;
    if (!isObject(m) || !team1 || !team2) {
      return { ok: false, message: `Match ${i + 1} must have two Teams of two players` };
    }
    if (!isObject(m.score)) return { ok: false, message: `Match ${i + 1} must have a score` };
    matches.push({ team1, team2, score: { team1: m.score.team1, team2: m.score.team2 }, keep: m.keep === true });
  }

  const event = typeof raw.event === "string" ? normaliseName(raw.event) || null : null;
  return { ok: true, batch: { event, matches } };
}

/** Whether a score is two whole numbers of 0 or more that aren't tied. */
export function scoreProblem(score: BatchMatch["score"]): MatchProblem | null {
  const ok = (n: unknown) => typeof n === "number" && Number.isInteger(n) && n >= 0;
  if (!ok(score.team1) || !ok(score.team2)) return "invalid_score";
  if (score.team1 === score.team2) return "tied_score";
  return null;
}
