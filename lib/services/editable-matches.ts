/**
 * The Matches a Recorder can still fix: those they recorded today (club time),
 * as the home screen lists them.
 */

import { correctionWindowEnd } from "@/lib/correction-window";

export interface EditableMatch {
  id: string;
  /** ISO time the Match was recorded. */
  recordedAt: string;
  /** ISO time the correction window closes (midnight, club time). */
  expiresAt: string;
  team1: string[];
  team2: string[];
  /** Each Game's score, Team 1 first, in game order: "11–1" or "11–1, 9–11". */
  score: string;
  event: string | null;
}

/** The fields of a Match the list reads. */
export const EDITABLE_MATCH_INCLUDE = {
  participants: { select: { team: true, player: { select: { displayName: true } } } },
  games: { select: { gameOrder: true, team1Score: true, team2Score: true } },
} as const;

export interface EditableMatchRow {
  id: string;
  createdAt: Date;
  tag: string | null;
  participants: { team: number; player: { displayName: string } }[];
  games: { gameOrder: number; team1Score: number; team2Score: number }[];
}

export function toEditableMatch(row: EditableMatchRow): EditableMatch {
  const team = (n: number) =>
    row.participants.filter((p) => p.team === n).map((p) => p.player.displayName).sort();
  return {
    id: row.id,
    recordedAt: row.createdAt.toISOString(),
    expiresAt: correctionWindowEnd(row.createdAt).toISOString(),
    team1: team(1),
    team2: team(2),
    score: [...row.games]
      .sort((a, b) => a.gameOrder - b.gameOrder)
      .map((g) => `${g.team1Score}–${g.team2Score}`)
      .join(", "),
    event: row.tag,
  };
}
