/**
 * A Round on Courts (#154): the Matches played at the same time, one on each court, filled in and
 * scored together by a Club's Scorekeeper or Admin, then saved at once. Nothing new is stored: a
 * Round's Matches are ordinary Matches of the Event, and the Round and its court numbers live on
 * the phone only. Pure functions; the screen renders them.
 *
 * Each court is a Draft. Every spot on a Round's courts is "+ Player", so each court's Draft is for
 * Others; with Recording for Me, the Recorder is fixed in Court 1's first spot.
 */

import {
  blankDraft,
  clearSlot,
  draftFromSaved,
  fillSlot,
  isFinished,
  isInMatch,
  setScore,
  toBatchMatch,
  winner,
  type Draft,
  type DraftPlayer,
  type RecordingFor,
  type SavedPlayer,
} from "./draft";

/** A spot on one of the Round's courts: its court (0 for Court 1) and its slot on that court's Draft. */
export interface Spot {
  court: number;
  slot: number;
}

export interface Round {
  /** Round 1, Round 2, …: counted up with each Round saved on this screen, back to 1 on a reload (#155 keeps it). */
  number: number;
  courts: Draft[];
}

/** A Round with its courts empty; with Me, you're in Court 1's first spot. */
export function blankRound(number: number, courts: number, recordingFor: RecordingFor, myName: string): Round {
  return {
    number,
    courts: Array.from({ length: Math.max(1, courts) }, (_, i) => courtDraft(i === 0 && recordingFor === "me", myName)),
  };
}

/** An empty court, with the Recorder in its first spot or not. */
function courtDraft(withMe: boolean, myName: string): Draft {
  const court = blankDraft("others", myName);
  return withMe ? { ...court, slots: [{ kind: "me", name: myName }, null, null, null] } : court;
}

/** The Roster's Players ÷ 4, rounded down, and never below one court; one court with no Event. */
export function startingCourts(rosterSize: number | null): number {
  return Math.max(1, Math.floor((rosterSize ?? 0) / 4));
}

/** − and +: an empty court at the end, or the last court taken away; never below one court. */
export function withCourtCount(round: Round, count: number): Round {
  const n = Math.max(1, count);
  const courts = round.courts.slice(0, n);
  while (courts.length < n) courts.push(courtDraft(false, ""));
  return { ...round, courts };
}

/** Nobody but you is on a court yet, and nothing is scored: the count can still follow the Roster. */
export function isUntouched(round: Round): boolean {
  return round.courts.every((d) => d.slots.every((p) => !p || p.kind === "me") && d.scores.every((x) => x === null));
}

const isEmpty = (round: Round, { court, slot }: Spot) => round.courts[court]?.slots[slot] === null;

/**
 * The spot that glows, the one the next Player tapped goes into: the empty spot tapped last, or else
 * the first empty spot, court by court; null once every court is full.
 */
export function glowingSpot(round: Round, chosen: Spot | null): Spot | null {
  if (chosen && isEmpty(round, chosen)) return chosen;
  for (const [court, draft] of round.courts.entries()) {
    const slot = draft.slots.indexOf(null);
    if (slot !== -1) return { court, slot };
  }
  return null;
}

/** Whether a Player (by id) is on any of the Round's courts. */
export function isOnRound(round: Round, playerId: string): boolean {
  return round.courts.some((d) => d.slots.some((p) => p?.kind === "player" && p.id === playerId));
}

/** Puts a Player in an empty spot; someone already on any court isn't put on a second one. */
export function fillSpot(round: Round, spot: Spot, player: DraftPlayer): Round {
  const who = player.kind === "player" ? { id: player.id, name: player.name } : { name: player.name };
  if (round.courts.some((d) => isInMatch(d, who))) return round;
  return onCourt(round, spot.court, (d) => fillSlot(d, spot.slot, player));
}

/** A tapped name's spot is cleared; you stay in yours. */
export function clearSpot(round: Round, spot: Spot): Round {
  return onCourt(round, spot.court, (d) => clearSlot(d, spot.slot));
}

/** The Round with one court changed. */
function onCourt(round: Round, court: number, change: (d: Draft) => Draft): Round {
  return { ...round, courts: round.courts.map((d, i) => (i === court ? change(d) : d)) };
}

/** A court's score, from its sheet: both Teams' points, Team 1's first. */
export function scoreCourt(round: Round, court: number, [team1, team2]: [number, number]): Round {
  return onCourt(round, court, (d) => setScore(setScore(d, 0, team1), 1, team2));
}

/** A court is scored with its four in and a winner: level scores, or a spot cleared since, aren't. */
export function isCourtScored(court: Draft): boolean {
  const w = winner(court);
  return isFinished(court) && w !== null && w !== "tie";
}

export const scoredCount = (round: Round) => round.courts.filter(isCourtScored).length;
export const allScored = (round: Round) => scoredCount(round) === round.courts.length;

/** The Round's heading: "Round 1" while names go in, then "Round 1 · tap each score", then "· all scored". */
export function roundQuestion(round: Round): string {
  const title = `Round ${round.number}`;
  if (allScored(round)) return `${title} · all scored`;
  return round.courts.every((d) => !d.slots.includes(null)) ? `${title} · tap each score` : title;
}

const matches = (n: number) => `${n} ${n === 1 ? "Match" : "Matches"}`;

/** The Saved note after a Round: "Round 1 saved · 3 Matches". */
export const roundSavedLine = (round: Round) => `Round ${round.number} saved · ${matches(round.courts.length)}`;

/** Save's words once every court is scored: "Save Round 1 · 3 Matches". */
export const saveRoundLabel = (round: Round) => `Save Round ${round.number} · ${matches(round.courts.length)}`;

/** With Others, you leave Court 1; with Me, you're back in its first spot, in place of whoever was there. */
export function switchRoundRecordingFor(round: Round, recordingFor: RecordingFor, myName: string): Round {
  const courts = round.courts.map((d) => ({
    ...d,
    slots: d.slots.map((p) => (p?.kind === "me" ? null : p)) as Draft["slots"],
  }));
  if (recordingFor === "me") courts[0]!.slots[0] = { kind: "me", name: myName };
  return { ...round, courts };
}

/** The Round as one POST /api/matches batch: a Match a court, Court 1 first. */
export function toRoundBatch(round: Round, keep: boolean) {
  return round.courts.map((d) => toBatchMatch(d, keep));
}

/** After a save, the next Round: the same number of courts, empty, until the fill of #155. */
export function nextRound(round: Round, recordingFor: RecordingFor, myName: string): Round {
  return blankRound(round.number + 1, round.courts.length, recordingFor, myName);
}

/** A Match as Undo gives it back (lib/services/undo.ts). */
interface UndoneCourt {
  id: string;
  team1: SavedPlayer[];
  team2: SavedPlayer[];
  score: { team1: number; team2: number } | null;
}

/**
 * Undo of a whole Round (#149): its Matches, in the order they were saved (`matchIds`, Court 1
 * first), back on their courts, filled in and scored. Null when Undo didn't give back each one.
 */
export function roundFromUndone(number: number, matchIds: string[], undone: UndoneCourt[], myName: string): Round | null {
  const courts: Draft[] = [];
  for (const id of matchIds) {
    const m = undone.find((u) => u.id === id);
    if (!m) return null;
    courts.push({ ...draftFromSaved(m, myName), recordingFor: "others" });
  }
  return courts.length > 0 ? { number, courts } : null;
}
