/**
 * How the next Round on Courts fills itself (#155): Winners up, Shuffle or Same, and who sits out
 * when there are more Players than spots. Pure functions; lib/enter/round.ts puts them on a Round.
 *
 * - **Winners up.** Each court's winners move up a court (Court 1's stay) and its losers move down
 *   a court. Whoever sat out comes in on the last court, and Players new to the Roster after them.
 *   Partners split: each Team has one Player from each of the two Teams that came to the court.
 * - **Shuffle.** The courts filled at random, with as few partners as possible kept together.
 * - **Same.** Each court's four as they were, Teams and all; whoever sat out still sits out.
 *
 * Sitting out goes in turn: those who have sat out least sit out next, ties going to the last
 * court's losers. Whoever sat out the Round before plays first, and the Recorder, recording their
 * own Matches, never sits out.
 */

import { nameKey } from "@/lib/name-key";
import { winner, type Draft, type DraftPlayer } from "./draft";

export type FillWay = "winners" | "shuffle" | "same";

/** Who is who across Rounds: the Recorder, a Player by id, or a new name by its key. */
export function playerKey(p: DraftPlayer): string {
  if (p.kind === "me") return "me";
  return p.kind === "player" ? `id:${p.id}` : `new:${nameKey(p.name)}`;
}

export interface FillFrom {
  /** The number of courts to fill. */
  courts: number;
  /** The Round before, as saved: its courts, scored. */
  before: Draft[];
  /** Who sat out the Round before: they play first. */
  satOutBefore: DraftPlayer[];
  /** Everyone playing now: on a court or sitting out. */
  playing: DraftPlayer[];
  /** How many Rounds each Player has sat out so far, by playerKey. */
  satOut: Record<string, number>;
  random: () => number;
}

export interface Filled {
  courts: Draft[];
  sittingOut: DraftPlayer[];
}

const present = (p: DraftPlayer | null): p is DraftPlayer => p !== null;
const teamOf = (d: Draft, team: 0 | 1) => [d.slots[team * 2], d.slots[team * 2 + 1]].filter(present);
const winnersOf = (d: Draft) => teamOf(d, winner(d) === 1 ? 1 : 0);
const losersOf = (d: Draft) => teamOf(d, winner(d) === 1 ? 0 : 1);

/**
 * Everyone playing, from the top of Winners up to its bottom: Court 1's winners, Court 2's winners,
 * Court 1's losers, Court 3's winners, Court 2's losers, …, whoever sat out, Players new since, and
 * last the last court's losers. Four at a time, that's each court of Winners up.
 */
function ladder({ before, satOutBefore, playing }: FillFrom): DraftPlayer[] {
  const order: DraftPlayer[] = [...(before[0] ? winnersOf(before[0]) : [])];
  for (let k = 1; k < before.length; k++) order.push(...winnersOf(before[k]!), ...losersOf(before[k - 1]!));
  const lastLosers = before.length > 0 ? losersOf(before[before.length - 1]!) : [];
  const known = new Set([...order, ...lastLosers, ...satOutBefore].map(playerKey));
  order.push(...satOutBefore, ...playing.filter((p) => !known.has(playerKey(p))), ...lastLosers);

  // Only those playing now, once each, as they are now.
  const now = new Map(playing.map((p) => [playerKey(p), p]));
  const seen = new Set<string>();
  return order.flatMap((p) => {
    const key = playerKey(p);
    const live = now.get(key);
    if (!live || seen.has(key)) return [];
    seen.add(key);
    return [live];
  });
}

const playsFirst = (from: FillFrom) => new Set(from.satOutBefore.map(playerKey));

/** Who sits out: as many as there are Players past the spots, in turn, from the bottom of the ladder up. */
function sitters(order: DraftPlayer[], from: FillFrom): Set<string> {
  const spare = order.length - 4 * from.courts;
  if (spare <= 0) return new Set();
  const first = playsFirst(from);
  const candidates = order
    .map((p, at) => ({ key: playerKey(p), at, playsFirst: first.has(playerKey(p)) }))
    .filter((c) => c.key !== "me")
    .sort((a, b) => Number(a.playsFirst) - Number(b.playsFirst) || (from.satOut[a.key] ?? 0) - (from.satOut[b.key] ?? 0) || b.at - a.at);
  return new Set(candidates.slice(0, spare).map((c) => c.key));
}

/** Four at a time, a court each: the first two split, one in each Team, as are the second two. */
function layOut(players: DraftPlayer[], courts: number): Draft[] {
  return Array.from({ length: courts }, (_, i) => {
    const [a = null, b = null, c = null, d = null] = players.slice(i * 4, i * 4 + 4);
    return { recordingFor: "others", slots: [a, c, b, d], scores: [null, null] };
  });
}

/** Partners who were a Team in the Round before, counted across the courts. */
function keptPartners(courts: Draft[], before: Draft[]): number {
  const teamKey = (x: DraftPlayer | null, y: DraftPlayer | null) => (x && y ? [playerKey(x), playerKey(y)].sort().join("+") : "");
  const teams = (d: Draft) => [teamKey(d.slots[0], d.slots[1]), teamKey(d.slots[2], d.slots[3])].filter(Boolean);
  const was = new Set(before.flatMap(teams));
  return courts.flatMap(teams).filter((t) => was.has(t)).length;
}

function shuffled<T>(list: T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Tries at a Shuffle without partners from the Round before; the one keeping fewest is used. */
const SHUFFLE_TRIES = 40;

export function fillCourts(way: FillWay, from: FillFrom): Filled {
  const order = ladder(from);

  if (way === "same") {
    const now = new Map(order.map((p) => [playerKey(p), p]));
    const courts = Array.from({ length: from.courts }, (_, i): Draft => {
      const slots = (from.before[i]?.slots ?? [null, null, null, null]).map((p) => (p && now.get(playerKey(p))) ?? null);
      return { recordingFor: "others", slots: slots as Draft["slots"], scores: [null, null] };
    });
    const placed = new Set(courts.flatMap((d) => d.slots.filter(present).map(playerKey)));
    const waiting = order.filter((p) => !placed.has(playerKey(p)));
    const first = playsFirst(from);
    return { courts, sittingOut: [...waiting.filter((p) => first.has(playerKey(p))), ...waiting.filter((p) => !first.has(playerKey(p)))] };
  }

  const sitOut = sitters(order, from);
  const sittingOut = order.filter((p) => sitOut.has(playerKey(p)));
  const playingNow = order.filter((p) => !sitOut.has(playerKey(p)));
  if (way === "winners") return { courts: layOut(playingNow, from.courts), sittingOut };

  let best = layOut(shuffled(playingNow, from.random), from.courts);
  for (let i = 1; i < SHUFFLE_TRIES && keptPartners(best, from.before) > 0; i++) {
    const next = layOut(shuffled(playingNow, from.random), from.courts);
    if (keptPartners(next, from.before) < keptPartners(best, from.before)) best = next;
  }
  return { courts: best, sittingOut };
}
