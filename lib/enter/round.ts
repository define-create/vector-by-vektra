/**
 * A Round on Courts (#154): the Matches played at the same time, one on each court, filled in and
 * scored together by a Club's Scorekeeper or Admin, then saved at once. Nothing new is stored: a
 * Round's Matches are ordinary Matches of the Event, and the Round and its court numbers live on
 * the phone only. Pure functions; the screen renders them.
 *
 * Each court is a Draft. Every spot on a Round's courts is "+ Player", so each court's Draft is for
 * Others; with Recording for Me, the Recorder starts in Court 1's first spot, and from Round 2 on
 * moves with the fill like anyone, but is never cleared and never sits out.
 *
 * From Round 2 on, the courts fill themselves from the Round before (#155, lib/enter/round-fill.ts),
 * and the Round keeps who sits out. The phone keeps the whole Round for the Event and the Club Day.
 */

import { nameKey } from "@/lib/name-key";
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
import { fillCourts, playerKey, type FillWay } from "./round-fill";

export type { FillWay } from "./round-fill";

/** A spot on one of the Round's courts: its court (0 for Court 1) and its slot on that court's Draft. */
export interface Spot {
  court: number;
  slot: number;
}

export interface Round {
  /** Round 1, Round 2, …: counted up with each Round saved, for the Event and the Club Day. */
  number: number;
  courts: Draft[];
  /** From Round 2 on, how it was filled and who sits out; null for Round 1, whose names go in by hand. */
  fill: RoundFill | null;
}

export interface RoundFill {
  way: FillWay;
  /** Who sits out this Round, in the order shown: a name cleared from a court comes first. */
  sittingOut: DraftPlayer[];
  /** The Round before, as saved, so the courts can be filled again another way. */
  before: Draft[];
  /** Who sat out the Round before: they play first. */
  satOutBefore: DraftPlayer[];
  /** How many Rounds each Player has sat out so far, by playerKey, the Round before included. */
  satOut: Record<string, number>;
}

/** A Round with its courts empty; with Me, you're in Court 1's first spot. */
export function blankRound(number: number, courts: number, recordingFor: RecordingFor, myName: string): Round {
  return {
    number,
    courts: Array.from({ length: Math.max(1, courts) }, (_, i) => courtDraft(i === 0 && recordingFor === "me", myName)),
    fill: null,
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

/**
 * Puts a Player in an empty spot; someone already on any court isn't put on a second one. A Player
 * sitting out no longer is.
 */
export function fillSpot(round: Round, spot: Spot, player: DraftPlayer): Round {
  const who = player.kind === "player" ? { id: player.id, name: player.name } : { name: player.name };
  if (round.courts.some((d) => isInMatch(d, who))) return round;
  const filled = onCourt(round, spot.court, (d) => fillSlot(d, spot.slot, player));
  return filled === round ? round : withSittingOut(filled, (out) => out.filter((p) => playerKey(p) !== playerKey(player)));
}

/** A tapped name's spot is cleared, and from Round 2 on that Player sits out, first; you stay in yours. */
export function clearSpot(round: Round, spot: Spot): Round {
  const p = playerAt(round, spot);
  if (!p || p.kind === "me") return round;
  const cleared = onCourt(round, spot.court, (d) => clearSlot(d, spot.slot));
  return withSittingOut(cleared, (out) => [p, ...out]);
}

/** A Player tapped on another court moves into the glowing spot (#155); their old spot is left empty, to glow next. */
export function moveToSpot(round: Round, to: Spot, from: Spot): Round {
  const p = playerAt(round, from);
  if (!p || !isEmpty(round, to)) return round;
  const lifted = onCourt(round, from.court, (d) => mapSlots(d, (q, i) => (i === from.slot ? null : q)));
  return onCourt(lifted, to.court, (d) => mapSlots(d, (q, i) => (i === to.slot ? p : q)));
}

/**
 * From Round 2 on, while a spot tapped or cleared glows, a name tapped on another court moves there
 * rather than clearing (#155). A spot left empty by the fill, glowing by itself, doesn't draw names.
 */
export function movesOnTap(round: Round, chosen: Spot | null, tapped: Spot): chosen is Spot {
  return round.fill !== null && chosen !== null && isEmpty(round, chosen) && chosen.court !== tapped.court;
}

/** From Round 2 on, the Round with its Sitting out changed; Round 1 keeps none. */
function withSittingOut(round: Round, change: (out: DraftPlayer[]) => DraftPlayer[]): Round {
  return round.fill ? { ...round, fill: { ...round.fill, sittingOut: change(round.fill.sittingOut) } } : round;
}

/** Whoever is in a spot, or null. */
export const playerAt = (round: Round, { court, slot }: Spot): DraftPlayer | null => round.courts[court]?.slots[slot] ?? null;

/** A court with each spot changed. */
const mapSlots = (d: Draft, change: (p: DraftPlayer | null, slot: number) => DraftPlayer | null): Draft => ({
  ...d,
  slots: d.slots.map(change) as Draft["slots"],
});

const present = (p: DraftPlayer | null): p is DraftPlayer => p !== null;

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

/**
 * The Round's heading. Round 1: "Round 1" while names go in, then "Round 1 · tap each score", then
 * "· all scored". From Round 2, filled already: "Round 2", "Round 2 · who plays here?" while a spot
 * glows, and "· all scored".
 */
export function roundQuestion(round: Round, glowing: Spot | null = null): string {
  const title = `Round ${round.number}`;
  if (allScored(round)) return `${title} · all scored`;
  if (round.fill) return glowing ? `${title} · who plays here?` : title;
  return round.courts.every((d) => !d.slots.includes(null)) ? `${title} · tap each score` : title;
}

const matches = (n: number) => `${n} ${n === 1 ? "Match" : "Matches"}`;

/** The Saved note after a Round: "Round 1 saved · 3 Matches". */
export const roundSavedLine = (round: Round) => `Round ${round.number} saved · ${matches(round.courts.length)}`;

/** Save's words once every court is scored: "Save Round 1 · 3 Matches". */
export const saveRoundLabel = (round: Round) => `Save Round ${round.number} · ${matches(round.courts.length)}`;

/**
 * With Others, you leave your court; with Me, you're back in Court 1's first spot, in place of
 * whoever was there, who sits out from Round 2 on. Already on a court with Me, you stay where you
 * are, under your name.
 */
export function switchRoundRecordingFor(round: Round, recordingFor: RecordingFor, myName: string): Round {
  const me: DraftPlayer = { kind: "me", name: myName };
  const onCourts = round.courts.some((d) => d.slots.some((p) => p?.kind === "me"));
  if (recordingFor === "me" && onCourts) {
    return { ...round, courts: round.courts.map((d) => mapSlots(d, (p) => (p?.kind === "me" ? me : p))) };
  }
  const courts = round.courts.map((d) => mapSlots(d, (p) => (p?.kind === "me" ? null : p)));
  if (recordingFor === "others") return { ...round, courts };
  const displaced = courts[0]!.slots[0];
  courts[0]!.slots[0] = me;
  return displaced ? withSittingOut({ ...round, courts }, (out) => [displaced, ...out]) : { ...round, courts };
}

/** The Round as one POST /api/matches batch: a Match a court, Court 1 first. */
export function toRoundBatch(round: Round, keep: boolean) {
  return round.courts.map((d) => toBatchMatch(d, keep));
}

/** Everyone in the Round: on a court, then sitting out. */
export function whoIsPlaying(round: Round): DraftPlayer[] {
  return [...round.courts.flatMap((d) => d.slots.filter(present)), ...(round.fill?.sittingOut ?? [])];
}

/** After a save, the next Round (#155): the same number of courts, filled by Winners up. */
export function nextRound(
  saved: Round,
  {
    sittingOut,
    playing,
    made = [],
    random,
  }: {
    /** Who sat out the Round saved. */
    sittingOut: DraftPlayer[];
    /** Everyone on the Roster, beside those in the Round saved. */
    playing: DraftPlayer[];
    /** The Players the save made of new names. */
    made?: { id: string; displayName: string }[];
    random: () => number;
  },
): Round {
  const asSaved = (p: DraftPlayer): DraftPlayer => {
    if (p.kind !== "new") return p;
    const player = made.find((n) => nameKey(n.displayName) === nameKey(p.name));
    return player ? { kind: "player", id: player.id, name: player.displayName } : p;
  };
  const before = saved.courts.map((d) => mapSlots(d, (p) => p && asSaved(p)));
  const satOutBefore = sittingOut.map(asSaved);
  const satOut = { ...saved.fill?.satOut };
  for (const p of satOutBefore) satOut[playerKey(p)] = (satOut[playerKey(p)] ?? 0) + 1;
  const everyone = [...before.flatMap((d) => d.slots.filter(present)), ...satOutBefore, ...playing.map(asSaved)];
  const next: Round = {
    number: saved.number + 1,
    courts: saved.courts,
    fill: { way: "winners", sittingOut: [], before, satOutBefore, satOut },
  };
  return refillRound(next, "winners", everyone, random);
}

/**
 * The courts filled again (#155): Winners up, Shuffle or Same, for everyone playing (by default
 * whoever is in the Round now), its scores gone. Round 1 has nothing to fill from.
 */
export function refillRound(round: Round, way: FillWay, playing: DraftPlayer[] = whoIsPlaying(round), random: () => number = Math.random): Round {
  if (!round.fill) return round;
  const unique = [...new Map(playing.map((p) => [playerKey(p), p])).values()];
  const { courts, sittingOut } = fillCourts(way, { ...round.fill, courts: round.courts.length, playing: unique, random });
  return { ...round, courts, fill: { ...round.fill, way, sittingOut } };
}

/**
 * "Eli and Fay play first in Round 3.": whoever sits out, by first name, or all in full when two
 * share one; null when nobody does.
 */
export function sittingOutLine(round: Round): string | null {
  const full = (round.fill?.sittingOut ?? []).map((p) => p.name.trim());
  const first = full.map((n) => n.split(/\s+/)[0]!);
  const out = new Set(first.map(nameKey)).size === first.length ? first : full;
  if (out.length === 0) return null;
  const who = out.length === 1 ? out[0] : `${out.slice(0, -1).join(", ")} and ${out[out.length - 1]}`;
  return `${who} play${out.length === 1 ? "s" : ""} first in Round ${round.number + 1}.`;
}

/**
 * Today's Undo with a Round on the screen: the Match back (`back`, Court 1 of the Round before) with
 * as many courts as now. From Round 2 on it's still a filled Round: whoever sat out it sits out again,
 * their turn taken off the counts until it's saved again. Round 1 is Round 1 again.
 */
export function undoneIntoRound(current: Round, back: Round): Round {
  const round = { ...withCourtCount(back, current.courts.length), fill: null };
  if (back.number === 1 || !current.fill) return round;
  const { way, satOutBefore, satOut } = current.fill;
  const counts = { ...satOut };
  for (const p of satOutBefore) counts[playerKey(p)] = Math.max(0, (counts[playerKey(p)] ?? 0) - 1);
  return { ...round, fill: { way, sittingOut: satOutBefore, before: [], satOutBefore: [], satOut: counts } };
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
  return courts.length > 0 ? { number, courts, fill: null } : null;
}

const isPlayerOrEmpty = (p: unknown) =>
  p === null ||
  (typeof p === "object" &&
    typeof (p as DraftPlayer).name === "string" &&
    ["me", "player", "new"].includes((p as DraftPlayer).kind) &&
    ((p as DraftPlayer).kind !== "player" || typeof (p as { id?: unknown }).id === "string"));
const isCourt = (d: unknown) =>
  typeof d === "object" &&
  d !== null &&
  Array.isArray((d as Draft).slots) &&
  (d as Draft).slots.length === 4 &&
  (d as Draft).slots.every(isPlayerOrEmpty) &&
  Array.isArray((d as Draft).scores) &&
  (d as Draft).scores.length === 2 &&
  (d as Draft).scores.every((x) => x === null || Number.isInteger(x));
const isPlayers = (v: unknown) => Array.isArray(v) && v.every((p) => p !== null && isPlayerOrEmpty(p));

/** A Round as the phone keeps it (lib/enter/device-prefs.ts): anything else is read as no Round. */
export function isRound(v: unknown): v is Round {
  if (typeof v !== "object" || v === null) return false;
  const r = v as Round;
  if (!Number.isInteger(r.number) || r.number < 1 || !Array.isArray(r.courts) || r.courts.length === 0 || !r.courts.every(isCourt)) return false;
  if (r.fill === null) return true;
  const f = r.fill as RoundFill | undefined;
  return (
    typeof f === "object" &&
    ["winners", "shuffle", "same"].includes(f.way) &&
    isPlayers(f.sittingOut) &&
    isPlayers(f.satOutBefore) &&
    Array.isArray(f.before) &&
    f.before.every(isCourt) &&
    typeof f.satOut === "object" &&
    f.satOut !== null &&
    Object.values(f.satOut).every((n) => Number.isInteger(n) && n >= 0)
  );
}
