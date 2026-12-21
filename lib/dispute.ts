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
