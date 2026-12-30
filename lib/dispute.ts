/**
 * The rules for raising a Dispute (spec #15, "Disputes"; ADR 0001), and how a
 * result is put into words. Nothing here touches the database or the network.
 */

import { startOfClubDayBefore } from "@/lib/time/club-day";

/** A Match can be disputed until the end of the 7th Club Day after its match date. */
export const DISPUTE_DAYS = 7;

export const MAX_NOTE_LENGTH = 500;

/** Why an Account can't raise a Dispute on a Match. */
export type DisputeBar = "void" | "not_in_match" | "recorded_by_you" | "too_late" | "already_disputed" | "expired";

export interface DisputableMatch {
  enteredByUserId: string;
  voidedAt: Date | null;
  /** A Correction keeps its original's, so the 7 days don't restart. */
  matchDate: Date;
  participants: { playerId: string }[];
  /** Its open and expired Disputes. */
  disputes: { status: string }[];
}

/** `playerId` is the Account's own Player, or null without one. */
export function disputeBar(
  match: DisputableMatch,
  { userId, playerId }: { userId: string; playerId: string | null },
  now: Date,
): DisputeBar | null {
  if (!playerId || !match.participants.some((p) => p.playerId === playerId)) return "not_in_match";
  // Its Recorder fixes it on the day, and after that asks an Admin.
  if (match.enteredByUserId === userId) return "recorded_by_you";
  if (match.voidedAt) return "void";
  if (match.disputes.some((d) => d.status === "open")) return "already_disputed";
  // Nobody settled the last one in time: the Match stays as recorded (#52).
  if (match.disputes.some((d) => d.status === "expired")) return "expired";
  if (match.matchDate < startOfClubDayBefore(now, DISPUTE_DAYS)) return "too_late";
  return null;
}

type Games = { team1Score: number; team2Score: number }[];

/** A Team of a proposed result: its Players (an existing one's id, or null for a new name) and points. */
export interface ProposedSide {
  players: { playerId: string | null; name: string }[];
  points: number;
}

/**
 * A proposed result in the order a Match's two Teams are shown (their Players' ids, in order):
 * "Riley & Jo 7–11 Lee & Kit", and its score alone, "7–11". Each proposed Team goes against the
 * shown Team it shares more Players with. `samePlayers` says it keeps every Player where they were.
 */
export function proposalAsShown(
  shown: [string[], string[]],
  sides: [ProposedSide, ProposedSide],
): { text: string; score: string; samePlayers: boolean } {
  const shared = (side: ProposedSide, ids: string[]) => side.players.filter((p) => p.playerId && ids.includes(p.playerId)).length;
  const lead = shared(sides[0], shown[0]) - shared(sides[1], shown[0]);
  const turned = lead < 0 || (lead === 0 && sides[1].players.some((p) => p.playerId === shown[0][0]));
  const [first, second] = turned ? [sides[1], sides[0]] : sides;
  // Each Team's Players in the order they're shown, any new one last.
  const place = (ids: string[]) => (p: ProposedSide["players"][number]) => {
    const i = p.playerId ? ids.indexOf(p.playerId) : -1;
    return i < 0 ? ids.length : i;
  };
  const names = (side: ProposedSide, ids: string[]) =>
    [...side.players].sort((a, b) => place(ids)(a) - place(ids)(b)).map((p) => p.name).join(" & ");
  const same = (side: ProposedSide, ids: string[]) => side.players.length === ids.length && shared(side, ids) === ids.length;
  const score = `${first.points}–${second.points}`;
  return {
    text: `${names(first, shown[0])} ${score} ${names(second, shown[1])}`,
    score,
    samePlayers: same(first, shown[0]) && same(second, shown[1]),
  };
}

/** "Sam & Jordan beat Riley & Casey 11–7", with every Game's score from the winners' side. */
export function resultText(team1: string[], team2: string[], games: Games): string {
  const won = games.filter((g) => g.team1Score > g.team2Score).length;
  const lost = games.filter((g) => g.team1Score < g.team2Score).length;
  const turned = lost > won;
  const score = games
    .map((g) => (turned ? `${g.team2Score}–${g.team1Score}` : `${g.team1Score}–${g.team2Score}`))
    .join(", ");
  const [first, second] = turned ? [team2, team1] : [team1, team2];
  return `${first.join(" & ")} ${won === lost ? "vs." : "beat"} ${second.join(" & ")} ${score}`;
}
