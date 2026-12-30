/**
 * The rules for raising a Dispute (spec #15, "Disputes"; ADR 0001), and how a
 * result is put into words. Nothing here touches the database or the network.
 */

import { startOfClubDayBefore } from "@/lib/time/club-day";

const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;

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

/** Midday on the last Club Day a Match played at `matchDate` can be disputed: the 7th after its own. */
export function lastDayToDispute(matchDate: Date): Date {
  return new Date(startOfClubDayBefore(matchDate, -DISPUTE_DAYS).getTime() + TWELVE_HOURS_MS);
}

type Games = { team1Score: number; team2Score: number }[];

/** A Team of a proposed result: its Players (an existing one's id, or null for a new name) and points. */
export interface ProposedTeam {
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
  teams: [ProposedTeam, ProposedTeam],
): { text: string; score: string; samePlayers: boolean } {
  const shared = (team: ProposedTeam, ids: string[]) => team.players.filter((p) => p.playerId && ids.includes(p.playerId)).length;
  const lead = shared(teams[0], shown[0]) - shared(teams[1], shown[0]);
  const swapped = lead < 0 || (lead === 0 && teams[1].players.some((p) => p.playerId === shown[0][0]));
  const [first, second] = swapped ? [teams[1], teams[0]] : teams;
  // Each Team's Players in the order they're shown, any new one last.
  const shownAt = (ids: string[]) => (p: ProposedTeam["players"][number]) => {
    const i = p.playerId ? ids.indexOf(p.playerId) : -1;
    return i < 0 ? ids.length : i;
  };
  const names = (team: ProposedTeam, ids: string[]) =>
    [...team.players].sort((a, b) => shownAt(ids)(a) - shownAt(ids)(b)).map((p) => p.name).join(" & ");
  const keepsPlayers = (team: ProposedTeam, ids: string[]) => team.players.length === ids.length && shared(team, ids) === ids.length;
  const score = `${first.points}–${second.points}`;
  return {
    text: `${names(first, shown[0])} ${score} ${names(second, shown[1])}`,
    score,
    samePlayers: keepsPlayers(first, shown[0]) && keepsPlayers(second, shown[1]),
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
