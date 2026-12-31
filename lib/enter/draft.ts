/**
 * The Match being filled in on the Enter Match screen (spec #15, "The Enter
 * Match screen"), as pure functions. The screen renders it; nothing here
 * touches the network.
 *
 * Four slots in reading order: Team 1 (slots 0 and 1), then Team 2 (2 and 3).
 * Recording for Me fixes the Recorder's own Player in slot 0. A name always
 * fills the first empty slot in Steps and Tray: which slot was looked at or tapped
 * last plays no part (an earlier "focused slot first" rule sent partners to Team 2).
 * Court draws the spots, so there a tapped empty spot is the one filled (#151).
 */

import { nameKey } from "@/lib/name-key";

export type RecordingFor = "me" | "others";

/** Someone in the Match: the Recorder, an existing Player, or a confirmed new name. */
export type DraftPlayer =
  | { kind: "me"; name: string }
  | { kind: "player"; id: string; name: string }
  | { kind: "new"; name: string };

export type Team = 0 | 1;

export interface Draft {
  recordingFor: RecordingFor;
  slots: [DraftPlayer | null, DraftPlayer | null, DraftPlayer | null, DraftPlayer | null];
  scores: [number | null, number | null];
}

/** A blank Match. With Me, the Recorder (named `myName`) is fixed in slot 0. */
export function blankDraft(recordingFor: RecordingFor, myName: string): Draft {
  return {
    recordingFor,
    slots: [recordingFor === "me" ? { kind: "me", name: myName } : null, null, null, null],
    scores: [null, null],
  };
}

/** Switches Recording for, keeping every other name and both scores. */
export function switchRecordingFor(draft: Draft, recordingFor: RecordingFor, myName: string): Draft {
  if (draft.recordingFor === recordingFor) return draft;
  const slots = draft.slots.map((p) => (p?.kind === "me" ? null : p)) as Draft["slots"];
  // With Me, the Recorder takes slot 0, replacing whoever was there.
  if (recordingFor === "me") slots[0] = { kind: "me", name: myName };
  return { ...draft, recordingFor, slots };
}

/** Slot 0 can't be cleared when it holds the Recorder. */
export function isFixed(draft: Draft, slot: number): boolean {
  return slot === 0 && draft.slots[0]?.kind === "me";
}

/** The slot the next name fills, or -1 when all four are in. */
export function nextSlot(draft: Draft): number {
  return draft.slots.findIndex((p) => p === null);
}

/** Whether a Player (by id) or a new name is already in the Match. */
export function isInMatch(draft: Draft, who: { id?: string; name: string }): boolean {
  return draft.slots.some((p) => {
    if (!p) return false;
    if (who.id) return p.kind === "player" && p.id === who.id;
    return p.kind === "new" && nameKey(p.name) === nameKey(who.name);
  });
}

/** Puts a Player in the first empty slot. Someone already in the Match isn't added twice. */
export function fillNext(draft: Draft, player: DraftPlayer): Draft {
  return fillSlot(draft, nextSlot(draft), player);
}

/** Puts a Player in an empty slot. Someone already in the Match isn't added twice. */
export function fillSlot(draft: Draft, slot: number, player: DraftPlayer): Draft {
  if (slot < 0 || draft.slots[slot] || player.kind === "me") return draft;
  if (isInMatch(draft, player.kind === "player" ? { id: player.id, name: player.name } : { name: player.name })) {
    return draft;
  }
  const slots = [...draft.slots] as Draft["slots"];
  slots[slot] = player;
  return { ...draft, slots };
}

/**
 * The Court's spot being filled (#151): the empty spot tapped last, otherwise the first empty
 * one; -1 when all four are in.
 */
export function targetSlot(draft: Draft, chosen: number | null): number {
  if (chosen !== null && draft.slots[chosen] === null) return chosen;
  return nextSlot(draft);
}

export function clearSlot(draft: Draft, slot: number): Draft {
  if (isFixed(draft, slot) || !draft.slots[slot]) return draft;
  const slots = [...draft.slots] as Draft["slots"];
  slots[slot] = null;
  return { ...draft, slots };
}

export function setScore(draft: Draft, team: Team, score: number | null): Draft {
  const scores = [...draft.scores] as Draft["scores"];
  scores[team] = score;
  return { ...draft, scores };
}

export function clearScore(draft: Draft, team: Team): Draft {
  return setScore(draft, team, null);
}

/** The Team whose score is asked next (Team 1 first), or null when both are in. */
export function nextScoreTeam(draft: Draft): Team | null {
  if (draft.scores[0] === null) return 0;
  if (draft.scores[1] === null) return 1;
  return null;
}

/**
 * The Team the Tray's score pad is for: the one whose score box was tapped
 * while it's still empty, otherwise the next empty score. After a score the
 * pad moves to the other Team by itself.
 */
export function scoreTeamFor(draft: Draft, chosen: Team | null): Team | null {
  if (chosen !== null && draft.scores[chosen] === null) return chosen;
  return nextScoreTeam(draft);
}

/** The Tray's label for an empty slot: Partner / Opponent, or with Others, Player / Opponent. */
export function slotLabel(draft: Draft, slot: number): "Partner" | "Player" | "Opponent" {
  if (slot >= 2) return "Opponent";
  return draft.recordingFor === "me" ? "Partner" : "Player";
}

/** The Court's label for an empty spot (#151): Partner / Opponent, or with Others, Player for all four. */
export function spotLabel(draft: Draft, slot: number): "Partner" | "Player" | "Opponent" {
  if (draft.recordingFor === "others") return "Player";
  return slot >= 2 ? "Opponent" : "Partner";
}

/** Four Players and both scores. */
export function isFinished(draft: Draft): boolean {
  return nextSlot(draft) === -1 && nextScoreTeam(draft) === null;
}

/** The winning Team, "tie" for level scores, or null until both scores are in. */
export function winner(draft: Draft): Team | "tie" | null {
  const [a, b] = draft.scores;
  if (a === null || b === null) return null;
  if (a === b) return "tie";
  return a > b ? 0 : 1;
}

/** A Team's names, e.g. "Sam & Jordan", or with " and " for screen readers, "Sam and Jordan". */
export function teamNames(draft: Draft, team: Team, joiner: " & " | " and " = " & "): string {
  return [draft.slots[team * 2], draft.slots[team * 2 + 1]].map((p) => p?.name ?? "?").join(joiner);
}

/**
 * The names of the Matches' Players other than the Recorder, in the order
 * they come. Each name is said once: it's for a sentence, so two Players
 * with one name are read out once too.
 */
export function othersIn(drafts: Draft[]): string[] {
  const others = drafts.flatMap((d) => d.slots.filter((p): p is DraftPlayer => p !== null && p.kind !== "me"));
  return [...new Set(others.map((p) => p.name))];
}

/** "Sam & Jordan beat Riley & Casey 11–7", or null until there's a winner. */
export function resultLine(draft: Draft): string | null {
  const w = winner(draft);
  if (w === null || w === "tie") return null;
  const l: Team = w === 0 ? 1 : 0;
  return `${teamNames(draft, w)} beat ${teamNames(draft, l)} ${draft.scores[w]}–${draft.scores[l]}`;
}

/**
 * The saved Match in the Saved note (#150): from the Recorder's side with Me, their score first, as
 * "beat Lee & Sam 11–7" or "lost to Lee & Sam 9–11"; with Others, both Teams, as resultLine.
 */
export function savedLine(draft: Draft): string | null {
  if (draft.recordingFor === "others") return resultLine(draft);
  const w = winner(draft);
  if (w === null || w === "tie") return null;
  const score = `${draft.scores[0]}–${draft.scores[1]}`;
  return `${w === 0 ? "beat" : "lost to"} ${teamNames(draft, 1)} ${score}`;
}

/** A quick pick for the next Match: its name, and the four filled in with no score. */
export interface NextPick {
  name: "Same four" | "Swap partners";
  draft: Draft;
}

/**
 * Next Match? after a save (#150): the same four, then partners swapped both ways, the first slot
 * staying put. A new name comes back as the Player the save made of it, where the save said which.
 */
export function nextPicks(saved: Draft, newPlayers: { id: string; displayName: string }[]): NextPick[] {
  const made = (p: DraftPlayer | null): DraftPlayer | null => {
    if (p?.kind !== "new") return p;
    const player = newPlayers.find((n) => nameKey(n.displayName) === nameKey(p.name));
    return player ? { kind: "player", id: player.id, name: player.displayName } : p;
  };
  const [a, b, c, d] = saved.slots.map(made) as Draft["slots"];
  const pick = (name: NextPick["name"], slots: Draft["slots"]): NextPick => ({
    name,
    draft: { recordingFor: saved.recordingFor, slots, scores: [null, null] },
  });
  return [
    pick("Same four", [a, b, c, d]),
    pick("Swap partners", [a, c, b, d]),
    pick("Swap partners", [a, d, b, c]),
  ];
}

/** The question for an empty slot, the next one unless the Court says which, with its hint line (or null). */
export function nameQuestion(draft: Draft, slot = nextSlot(draft)): { question: string; hint: string | null } | null {
  if (slot === -1) return null;
  const me = draft.recordingFor === "me";
  const order = slot % 2 === 0 ? "first" : "second";
  if (slot < 2) {
    return me
      ? { question: "Who's your partner?", hint: null }
      : { question: "Who played?", hint: `Pick two · ${order}` };
  }
  return { question: me ? "Who did you play?" : "Who did they play?", hint: `Pick two · ${order}` };
}

/** One slot of the batch request (lib/services/match-batch.ts). */
function slotBody(p: DraftPlayer | null) {
  if (!p) throw new Error("The Match isn't finished");
  if (p.kind === "me") return { me: true };
  if (p.kind === "player") return { playerId: p.id };
  // A new name reaches a slot only after the screen's explicit confirmation.
  return { name: p.name, confirmed: true };
}

/** The finished Match as one entry of a POST /api/matches batch. */
export function toBatchMatch(draft: Draft, keep: boolean) {
  const [a, b, c, d] = draft.slots;
  return {
    team1: [slotBody(a), slotBody(b)],
    team2: [slotBody(c), slotBody(d)],
    score: { team1: draft.scores[0], team2: draft.scores[1] },
    keep,
  };
}

/** Someone in a saved Match, as Undo gives it back (#149); `you` is the Recorder. */
export interface SavedPlayer {
  playerId: string;
  name: string;
  you: boolean;
}

/**
 * A saved Match filled in again, as it was before Save, after Undo (#149). With the Recorder in
 * it, that's Recording for Me with their Team first; without them, Recording for Others.
 */
export function draftFromSaved(
  saved: { team1: SavedPlayer[]; team2: SavedPlayer[]; score: { team1: number; team2: number } | null },
  myName: string,
): Draft {
  const yoursSecond = saved.team2.some((p) => p.you);
  const [first, second] = yoursSecond ? [saved.team2, saved.team1] : [saved.team1, saved.team2];
  const recordingFor: RecordingFor = first.some((p) => p.you) ? "me" : "others";
  const slot = (p: SavedPlayer | undefined): DraftPlayer | null =>
    !p ? null : p.you && recordingFor === "me" ? { kind: "me", name: myName } : { kind: "player", id: p.playerId, name: p.name };
  // The Recorder first in their Team, where Recording for Me fixes them.
  const ordered = [...first].sort((a, b) => Number(b.you) - Number(a.you));
  const scores: Draft["scores"] = !saved.score
    ? [null, null]
    : yoursSecond
      ? [saved.score.team2, saved.score.team1]
      : [saved.score.team1, saved.score.team2];
  return { recordingFor, slots: [slot(ordered[0]), slot(ordered[1]), slot(second[0]), slot(second[1])], scores };
}
