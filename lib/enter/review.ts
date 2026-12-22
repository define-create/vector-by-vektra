/**
 * The review of several Matches before they're submitted together (spec #15,
 * "Review"), as pure functions. It holds the batch: what was read, what the
 * Recorder changed, each card's problems and the state of the submit button.
 * The screen renders it; nothing here touches the network.
 */

import { blankDraft, isInMatch, nextSlot, type Draft, type DraftPlayer, type Team } from "@/lib/enter/draft";
import { duplicateWarningText, type EarlierMatchSummary } from "@/lib/duplicate-warning";
import { nameKey } from "@/lib/name-key";
import { canonicalTeamsAndScore } from "@/lib/services/matchFingerprint";
import { clubDateLabel } from "@/lib/time/club-day";

/** A Player's latest Match that isn't Void. */
export interface LastPlayed {
  /** Its match date, as an ISO string. */
  at: string;
  event: string | null;
}

/** "last played Mar 3 · Tuesday Ladder", or "no Matches yet". */
export function lastPlayedText(last: LastPlayed | null, now: Date = new Date()): string {
  if (!last) return "no Matches yet";
  return `last played ${clubDateLabel(new Date(last.at), now)}${last.event ? ` · ${last.event}` : ""}`;
}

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
  /**
   * Players with exactly this name who are neither on the Roster nor among the
   * recent Players, by id, with their latest Match (null if none). They're
   * offered, never chosen for the Recorder, and so is a new Player, since the
   * name may be someone else's.
   */
  outside?: Record<string, LastPlayed | null>;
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

/** Why the server refused a card, or which other card it found it the same as. */
export type Refusal = { text: string } | { sameAs: number };

export interface ReviewCard extends ReadMatch {
  /** Its number on screen, which stays the same when others are dropped. */
  id: number;
  /** Made with "+ Add a Match" instead of read. */
  added: boolean;
  dropped: boolean;
  /** Why the server refused it, until something on the card changes. */
  refusal: Refusal | null;
  /** The duplicates the Recorder chose to Keep it despite, until something on the card changes. */
  kept: string[];
}

export interface Review {
  recorder: Recorder;
  /** The Event the batch is recorded under, null for No Event, undefined while it isn't known yet. */
  event: string | null | undefined;
  cards: ReviewCard[];
  /** Earlier Matches the server found, by checkKey: the same Match may not be a duplicate under another Event. */
  earlier: Record<string, EarlierMatchSummary>;
}

export type Problem =
  | { kind: "name"; slot: number; text: string; unsure: boolean; guesses: DraftPlayer[]; outside?: ReadName["outside"] }
  | { kind: "missing"; slot: number; text: string }
  | { kind: "twice"; slot: number; text: string }
  | { kind: "score"; team: Team; text: string }
  | { kind: "not_yours"; text: string }
  | { kind: "refused"; text: string }
  /** Probably recorded before, or twice in this batch: Keep or Drop. */
  | { kind: "duplicate"; text: string };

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

export function startReview(matches: ReadMatch[], recorder: Recorder, event: Review["event"]): Review {
  return {
    recorder,
    event,
    cards: matches.map((m, i) => ({ ...m, id: i + 1, added: false, dropped: false, refusal: null, kept: [] })),
    earlier: {},
  };
}

/** Another Event was chosen: its own earlier Matches count from now on. */
export const setEvent = (review: Review, event: Review["event"]): Review => ({ ...review, event });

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
    kept: [],
  };
  return { ...review, cards: [...cards, card] };
}

export const liveCards = (review: Review) => review.cards.filter((c) => !c.dropped);

/** Drops a card, or takes it back with Undo. */
export function setDropped(review: Review, id: number, dropped: boolean): Review {
  return { ...review, cards: review.cards.map((c) => (c.id === id ? { ...c, dropped } : c)) };
}

/** Keeps a card despite the duplicates it shows now. One found later asks again. */
export function keep(review: Review, id: number): Review {
  return {
    ...review,
    cards: review.cards.map((c) => (c.id === id ? { ...c, kept: duplicatesOf(review, c).map((d) => d.key) } : c)),
  };
}

/** Changes a card, which takes back what the server refused about it, and Keep. */
function change(review: Review, id: number, next: (card: ReviewCard) => ReviewCard): Review {
  return {
    ...review,
    cards: review.cards.map((c) => {
      if (c.id === id) return { ...next(c), refusal: null, kept: [] };
      return c.refusal && "sameAs" in c.refusal && c.refusal.sameAs === id ? { ...c, refusal: null } : c;
    }),
  };
}

const withPlayer = (card: ReviewCard, slot: number, player: DraftPlayer): ReviewCard => ({
  ...card,
  names: card.names.map((n, i) => (i === slot ? { ...n, player } : n)) as ReadMatch["names"],
});

/**
 * Puts a Player in a slot. A confirmed new name goes to every other card where
 * the same name is still open, so each new Player is confirmed once. So does a
 * Player chosen from those found outside the Roster and recent Players.
 */
export function choosePlayer(review: Review, id: number, slot: number, chosen: DraftPlayer): Review {
  const { recorder } = review;
  const isRecorder = chosen.kind === "player" && chosen.id === recorder.playerId;
  const player: DraftPlayer = isRecorder ? { kind: "me", name: recorder.name } : chosen;
  const read = review.cards.find((c) => c.id === id)?.names[slot];
  const written = read?.written ?? "";
  const changed = change(review, id, (c) => withPlayer(c, slot, player));

  let sameAnswer: (n: ReadName) => boolean;
  if (player.kind === "new") {
    const keys = new Set([nameKey(written), nameKey(player.name)].filter(Boolean));
    sameAnswer = (n) => keys.has(nameKey(n.written));
  } else if (player.kind === "player" && read?.outside && player.id in read.outside) {
    sameAnswer = (n) => nameKey(n.written) === nameKey(written) && !!n.outside && player.id in n.outside;
  } else {
    return changed;
  }
  return {
    ...changed,
    cards: changed.cards.map((card) => {
      const open = card.names.findIndex((n) => !n.player && sameAnswer(n));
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

/** Two Players change places: how wrong Teams are put right. */
export function swapPlayers(review: Review, id: number, slot: number, other: number): Review {
  return change(review, id, (card) => ({
    ...card,
    names: card.names.map((n, i) => card.names[i === slot ? other : i === other ? slot : i] ?? n) as ReadMatch["names"],
  }));
}

export function setCardScore(review: Review, id: number, team: Team, score: number): Review {
  return change(review, id, (c) => ({ ...c, scores: team === 0 ? [score, c.scores[1]] : [c.scores[0], score] }));
}

/** Marks what the server refused, by position in the batch that was sent. */
export function refuse(
  review: Review,
  refusals: { index: number; text?: string; sameAsIndex?: number; existing?: EarlierMatchSummary }[],
): Review {
  const sent = liveCards(review);
  const byId = new Map<number, Refusal>();
  const found: { key: string; existing: EarlierMatchSummary }[] = [];
  for (const { index, text, sameAsIndex, existing } of refusals) {
    const card = sent[index];
    const key = card && checkKey(review, card);
    const same = sameAsIndex === undefined ? undefined : sent[sameAsIndex];
    if (key && existing) found.push({ key, existing });
    if (card && same) byId.set(card.id, { sameAs: same.id });
    else if (card && text) byId.set(card.id, { text });
  }
  const cards = review.cards.map((c) => ({ ...c, refusal: byId.get(c.id) ?? null }));
  return noteEarlier({ ...review, cards }, found);
}

/** Notes the earlier Matches the check found. An answer that comes late does no harm: the key says what it's about. */
export function noteEarlier(review: Review, found: { key: string; existing: EarlierMatchSummary }[]): Review {
  return { ...review, earlier: { ...review.earlier, ...Object.fromEntries(found.map((f) => [f.key, f.existing])) } };
}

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

/** Whether someone is already in this card's Match, so isn't offered again. */
export function takenIn(review: Review, id: number): (p: DraftPlayer) => boolean {
  const names = review.cards.find((c) => c.id === id)?.names ?? [];
  const keys = new Set(names.flatMap((n) => (n.player ? [personKey(n.player)] : [])));
  if (keys.has("me") && review.recorder.playerId) keys.add(review.recorder.playerId);
  return (p) => keys.has(personKey(p));
}

/** A complete Match's Players, Teams and score, the same whichever way round it's written. Null until it's complete. */
export function matchKey({ recorder }: Review, card: ReviewCard): string | null {
  const [a, b] = card.scores;
  const keys = card.names.flatMap(({ player }) => {
    if (!player) return [];
    return [player.kind === "player" && player.id === recorder.playerId ? "me" : personKey(player)];
  });
  if (a === null || b === null || a === b || keys.length !== 4 || new Set(keys).size !== 4) return null;
  const [p1, p2, p3, p4] = keys as [string, string, string, string];
  const { teams, scores } = canonicalTeamsAndScore([p1, p2], [p3, p4], [{ team1Score: a, team2Score: b }]);
  return `${teams}|${scores}`;
}

/** What the server's duplicate check is asked about: this Match, under this Event. */
function checkKey(review: Review, card: ReviewCard): string | null {
  const key = review.event === undefined ? null : matchKey(review, card);
  return key && JSON.stringify([review.event, key]);
}

/** What a card is a probable duplicate of: an earlier card, an earlier Match, or both. */
function duplicatesOf(review: Review, card: ReviewCard): { key: string; text: string }[] {
  const live = liveCards(review);
  const key = matchKey(review, card);
  const refusedAs = card.refusal && "sameAs" in card.refusal ? card.refusal.sameAs : null;
  const same =
    (key && live.slice(0, live.indexOf(card)).find((c) => matchKey(review, c) === key)) ||
    live.find((c) => c.id === refusedAs);
  const earlier = review.earlier[checkKey(review, card) ?? ""];
  return [
    ...(same ? [{ key: `card:${same.id}`, text: `Same as Match ${same.id}.` }] : []),
    ...(earlier ? [{ key: `match:${earlier.id}`, text: duplicateWarningText(earlier) }] : []),
  ];
}

/** Whether the card is submitted although it's a probable duplicate. */
export function isKept(review: Review, card: ReviewCard): boolean {
  const found = duplicatesOf(review, card);
  return found.length > 0 && found.every((d) => card.kept.includes(d.key));
}

/** The Matches ready for the server's duplicate check, each once. */
export function matchesToCheck(review: Review): { key: string; draft: Draft }[] {
  const ready = new Map<string, Draft>();
  for (const card of liveCards(review)) {
    const key = checkKey(review, card);
    if (key && problemsOf(review, card).every((p) => p.kind === "duplicate")) ready.set(key, asDraft(card));
  }
  return [...ready].map(([key, draft]) => ({ key, draft }));
}

/** Why the card can't be submitted yet, one short line each. */
export function problemsOf(review: Review, card: ReviewCard): Problem[] {
  const problems: Problem[] = [];

  card.names.forEach(({ written, player, unsure, guesses, outside }, slot) => {
    if (player || !written) return;
    if (outside) {
      const text = `“${written}” isn’t on the Roster or among recent Players`;
      problems.push({ kind: "name", slot, text, unsure, guesses, outside });
      return;
    }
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

  if (card.refusal && "text" in card.refusal) problems.push({ kind: "refused", text: card.refusal.text });

  const undecided = duplicatesOf(review, card).filter((d) => !card.kept.includes(d.key));
  if (undecided.length > 0) problems.push({ kind: "duplicate", text: undecided.map((d) => d.text).join(" ") });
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
