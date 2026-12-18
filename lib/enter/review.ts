/**
 * The review of several Matches before they're submitted together (spec #15,
 * "Review"), as pure functions. It holds the batch: what was read, what the
 * Recorder changed, each card's problems and the state of the submit button.
 * The screen renders it; nothing here touches the network.
 */

import { blankDraft, isInMatch, nextSlot, type Draft, type DraftPlayer, type Team } from "@/lib/enter/draft";
import { nameKey } from "@/lib/name-key";

/** One name as it was read. */
export interface ReadName {
  /** The name as written in the text, or "" when none was given. */
  written: string;
  /** Who it is, or null until the Recorder says. */
  player: DraftPlayer | null;
  /** Without a Player: true when it's probably one of the guesses, false when nobody here seems to fit. */
  unsure: boolean;
  /** Best guesses, most likely first. */
  guesses: DraftPlayer[];
}

/** A Match as it was read: Team 1's two names, then Team 2's. */
export interface ReadMatch {
  names: [ReadName, ReadName, ReadName, ReadName];
  scores: Draft["scores"];
}

/** The Account reviewing. */
export interface Recorder {
  /** Its own Player, or null if it has none yet. */
  playerId: string | null;
  name: string;
  canRecordForOthers: boolean;
}

export interface Refusal {
  text: string;
  /** The other card it's the same as: dropping or changing either settles it. */
  sameAs?: number;
}

export interface ReviewCard extends ReadMatch {
  /** Its number on screen, which stays the same when others are dropped. */
  id: number;
  /** Made with "+ Add a Match" instead of read. */
  added: boolean;
  dropped: boolean;
  /** Why the server refused it, until something on the card changes. */
  refusal: Refusal | null;
}

export interface Review {
  recorder: Recorder;
  cards: ReviewCard[];
}

export type Problem =
  | { kind: "name"; slot: number; text: string; unsure: boolean; guesses: DraftPlayer[] }
  | { kind: "missing"; slot: number; text: string }
  | { kind: "twice"; slot: number; text: string }
  | { kind: "score"; team: Team; text: string }
  | { kind: "not_yours"; text: string }
  | { kind: "refused"; text: string };

export type SubmitState =
  | { kind: "ready"; label: string }
  /** Something to fix (amber), or only blank cards to fill in (grey). */
  | { kind: "fix"; label: string }
  | { kind: "fill"; label: string }
  | { kind: "none"; label: string };

export const matchesText = (n: number) => `${n} ${n === 1 ? "Match" : "Matches"}`;

// ---------------------------------------------------------------------------
// Changing the batch
// ---------------------------------------------------------------------------

export function startReview(matches: ReadMatch[], recorder: Recorder): Review {
  return {
    recorder,
    cards: matches.map((m, i) => ({ ...m, id: i + 1, added: false, dropped: false, refusal: null })),
  };
}

/** A blank card. The Recorder is in it unless they may record for Others. */
export function addMatch(review: Review): Review {
  const { recorder, cards } = review;
  const blank = blankDraft(recorder.canRecordForOthers ? "others" : "me", recorder.name);
  const card: ReviewCard = {
    id: cards.length + 1,
    names: blank.slots.map((player) => ({ written: "", player, unsure: false, guesses: [] })) as unknown as ReadMatch["names"],
    scores: blank.scores,
    added: true,
    dropped: false,
    refusal: null,
  };
  return { ...review, cards: [...cards, card] };
}

export const liveCards = (review: Review) => review.cards.filter((c) => !c.dropped);

/** Drops a card, or takes it back with Undo. */
export function setDropped(review: Review, id: number, dropped: boolean): Review {
  return { ...review, cards: review.cards.map((c) => (c.id === id ? { ...c, dropped } : c)) };
}

/** Changes a card, which takes back what the server refused about it. */
function change(review: Review, id: number, next: (card: ReviewCard) => ReviewCard): Review {
  return {
    ...review,
    cards: review.cards.map((c) => {
      if (c.id === id) return { ...next(c), refusal: null };
      return c.refusal?.sameAs === id ? { ...c, refusal: null } : c;
    }),
  };
}

const withPlayer = (card: ReviewCard, slot: number, player: DraftPlayer): ReviewCard => ({
  ...card,
  names: card.names.map((n, i) => (i === slot ? { ...n, player } : n)) as ReadMatch["names"],
});

/**
 * Puts a Player in a slot. A confirmed new name goes to every other card where
 * the same name is still open, so each new Player is confirmed once.
 */
export function choosePlayer(review: Review, id: number, slot: number, chosen: DraftPlayer): Review {
  const { recorder } = review;
  const isRecorder = chosen.kind === "player" && chosen.id === recorder.playerId;
  const player: DraftPlayer = isRecorder ? { kind: "me", name: recorder.name } : chosen;
  const written = review.cards.find((c) => c.id === id)?.names[slot]?.written ?? "";
  const changed = change(review, id, (c) => withPlayer(c, slot, player));
  if (player.kind !== "new") return changed;

  const keys = new Set([nameKey(written), nameKey(player.name)].filter(Boolean));
  return {
    ...changed,
    cards: changed.cards.map((card) => {
      const open = card.names.findIndex((n) => !n.player && keys.has(nameKey(n.written)));
      return open === -1 || isInMatch(asDraft(card), player) ? card : withPlayer(card, open, player);
    }),
  };
}

/** A name tapped in a blank card's grid: it fills the first empty slot. */
export function fillNextSlot(review: Review, id: number, player: DraftPlayer): Review {
  const card = review.cards.find((c) => c.id === id);
  const slot = card ? nextSlot(asDraft(card)) : -1;
  return slot === -1 ? review : choosePlayer(review, id, slot, player);
}

export function setCardScore(review: Review, id: number, team: Team, score: number): Review {
  return change(review, id, (c) => ({ ...c, scores: team === 0 ? [score, c.scores[1]] : [c.scores[0], score] }));
}

/** Marks what the server refused, by position in the batch that was sent. */
export function refuse(review: Review, refusals: { index: number; text: string; sameAsIndex?: number }[]): Review {
  const sent = liveCards(review);
  const byId = new Map<number, Refusal>();
  for (const { index, text, sameAsIndex } of refusals) {
    const card = sent[index];
    const same = sameAsIndex === undefined ? undefined : sent[sameAsIndex];
    if (card) byId.set(card.id, same ? { text: `Same as Match ${same.id}`, sameAs: same.id } : { text });
  }
  return { ...review, cards: review.cards.map((c) => ({ ...c, refusal: byId.get(c.id) ?? null })) };
}

/** Another Event was chosen: a duplicate under the old one may not be one there. */
export const clearRefusals = (review: Review) => refuse(review, []);

// ---------------------------------------------------------------------------
// Reading the batch
// ---------------------------------------------------------------------------

/** The card as a Match on Enter Match, for its winner, names and request body. */
export function asDraft(card: ReadMatch): Draft {
  return {
    recordingFor: "others",
    slots: card.names.map((n) => n.player) as unknown as Draft["slots"],
    scores: card.scores,
  };
}

/** The new names confirmed in this batch, offered on the other cards too. */
export function newNames(review: Review): DraftPlayer[] {
  const found = new Map<string, DraftPlayer>();
  for (const card of review.cards) {
    for (const { player } of card.names) if (player?.kind === "new") found.set(nameKey(player.name), player);
  }
  return [...found.values()];
}

/** Who someone is, to compare them. */
export function personKey(p: DraftPlayer): string {
  if (p.kind === "me") return "me";
  return p.kind === "new" ? `new:${nameKey(p.name)}` : p.id;
}

/** Why the card can't be submitted yet, one short line each. */
export function problemsOf(review: Review, card: ReviewCard): Problem[] {
  const problems: Problem[] = [];

  card.names.forEach(({ written, player, unsure, guesses }, slot) => {
    if (player || !written) return;
    const text = unsure ? `Check “${written}”` : `“${written}” isn’t a Player here`;
    problems.push({ kind: "name", slot, text, unsure, guesses });
  });
  const missing = card.names.flatMap((n, slot) => (!n.player && !n.written ? [slot] : []));
  if (missing.length > 0) {
    const text = missing.length === 1 ? "Player missing" : `${missing.length} Players missing`;
    problems.push({ kind: "missing", slot: missing[0]!, text });
  }

  const keys = card.names.map((n) => n.player && personKey(n.player));
  const slot = keys.findIndex((k, i) => k !== null && keys.indexOf(k) !== i);
  const twice = slot === -1 ? null : card.names[slot]!.player;
  if (twice) {
    problems.push({ kind: "twice", slot, text: twice.kind === "me" ? "You appear twice" : `${twice.name} appears twice` });
  }

  const [a, b] = card.scores;
  if (a === null || b === null) problems.push({ kind: "score", team: a === null ? 0 : 1, text: "Score missing" });
  else if (a === b) problems.push({ kind: "score", team: 0, text: `Tied score ${a}–${b}` });

  // Not said while a name is still open: that may be the Recorder.
  if (!review.recorder.canRecordForOthers && !keys.includes(null) && !keys.includes("me")) {
    const text = "You didn’t play in this Match. Only a Scorekeeper or an Admin can record it.";
    problems.push({ kind: "not_yours", text });
  }

  const { refusal } = card;
  const otherDropped = review.cards.some((c) => c.id === refusal?.sameAs && c.dropped);
  if (refusal && !otherDropped) problems.push({ kind: "refused", text: refusal.text });
  return problems;
}

/** A card from "+ Add a Match" with nothing wrong, only parts still empty: it shows the name grid. */
export function isBlank(card: ReviewCard, problems: Problem[]): boolean {
  const onlyEmpty = (p: Problem) => p.kind === "missing" || (p.kind === "score" && card.scores.includes(null));
  return card.added && problems.length > 0 && problems.every(onlyEmpty);
}

/** The first card that can't be submitted yet, to scroll to. */
export function firstProblemCard(review: Review): number | null {
  return liveCards(review).find((c) => problemsOf(review, c).length > 0)?.id ?? null;
}

export function submitState(review: Review): SubmitState {
  const live = liveCards(review);
  if (live.length === 0) return { kind: "none", label: "No Matches to submit" };

  const open = live.map((c) => ({ card: c, problems: problemsOf(review, c) })).filter((c) => c.problems.length > 0);
  if (open.length === 0) return { kind: "ready", label: `Submit ${matchesText(live.length)}` };
  if (open.every((c) => isBlank(c.card, c.problems))) {
    const label = open.length === 1 ? "Fill in the Match to submit" : `Fill in ${matchesText(open.length)} to submit`;
    return { kind: "fill", label };
  }
  return { kind: "fix", label: `Fix ${matchesText(open.length)} to submit` };
}

/** "sam" as dictated becomes "Sam"; a name written with any capital stays as it is. */
export function properName(written: string): string {
  return written === written.toLowerCase() ? written.replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase()) : written;
}
