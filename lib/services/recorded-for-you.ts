/**
 * "Recorded for you" on the home screen: the Matches of an Account's Player
 * that another Account recorded in the last 7 days, so the Player can check
 * them. Read fresh each time, unlike the rest of the home screen's data.
 */

import { prisma } from "@/lib/db";
import { disputeBar } from "@/lib/dispute";
import { BARRING_DISPUTES } from "@/lib/services/disputes";
import { startOfClubDayBefore } from "@/lib/time/club-day";

/** A Match stays in the list until the end of the 7th Club Day after it was recorded. */
export const RECORDED_FOR_YOU_DAYS = 7;

export interface RecordedMatch {
  id: string;
  /** ISO time the Match was played. */
  matchDate: string;
  /** ISO time it was recorded. Later than matchDate for a Correction. */
  recordedAt: string;
  recordedBy: string;
  event: string | null;
  outcome: "win" | "loss";
  partner: string;
  opponents: string[];
  /** Each Game's score, the Player's own Team first, in game order. */
  score: string;
  /** It has an open Dispute, by any of its Players. */
  disputed: boolean;
  /** A Correction of an older Match may be past its 7 days. */
  canDispute: boolean;
}

export interface RecordedForYou {
  /** Newest recorded first. */
  matches: RecordedMatch[];
  /** How many of them were recorded since the Account last opened the list. */
  unseen: number;
}

const MATCH_SELECT = {
  id: true,
  enteredByUserId: true,
  matchDate: true,
  createdAt: true,
  tag: true,
  enteredBy: { select: { displayName: true } },
  participants: { select: { playerId: true, team: true, player: { select: { displayName: true } } } },
  games: { select: { gameOrder: true, team1Score: true, team2Score: true } },
  voidedAt: true,
  disputes: BARRING_DISPUTES,
} as const;

interface MatchRow {
  id: string;
  enteredByUserId: string;
  matchDate: Date;
  createdAt: Date;
  tag: string | null;
  enteredBy: { displayName: string };
  participants: { playerId: string; team: number; player: { displayName: string } }[];
  games: { gameOrder: number; team1Score: number; team2Score: number }[];
  voidedAt: Date | null;
  disputes: { status: string }[];
}

function toRecordedMatch(row: MatchRow, userId: string, playerId: string, now: Date): RecordedMatch {
  const myTeam = row.participants.find((p) => p.playerId === playerId)?.team ?? 1;
  const games = [...row.games]
    .sort((a, b) => a.gameOrder - b.gameOrder)
    .map((g) => (myTeam === 1 ? [g.team1Score, g.team2Score] : [g.team2Score, g.team1Score]));
  const won = games.filter(([mine, theirs]) => mine! > theirs!).length;
  const lost = games.filter(([mine, theirs]) => mine! < theirs!).length;
  return {
    id: row.id,
    matchDate: row.matchDate.toISOString(),
    recordedAt: row.createdAt.toISOString(),
    recordedBy: row.enteredBy.displayName,
    event: row.tag,
    outcome: won > lost ? "win" : "loss",
    partner:
      row.participants.find((p) => p.team === myTeam && p.playerId !== playerId)?.player.displayName ?? "Unknown",
    opponents: row.participants
      .filter((p) => p.team !== myTeam)
      .map((p) => p.player.displayName)
      .sort(),
    score: games.map(([mine, theirs]) => `${mine}–${theirs}`).join(", "),
    disputed: row.disputes.some((d) => d.status === "open"),
    canDispute: disputeBar(row, { userId, playerId }, now) === null,
  };
}

export async function getRecordedForYou(userId: string, now: Date = new Date()): Promise<RecordedForYou> {
  const account = await prisma.user.findUnique({
    where: { id: userId },
    select: { recordedForYouSeenAt: true, player: { select: { id: true, deletedAt: true } } },
  });
  if (!account?.player || account.player.deletedAt) return { matches: [], unseen: 0 };

  const playerId = account.player.id;
  const rows = await prisma.match.findMany({
    where: {
      participants: { some: { playerId } },
      enteredByUserId: { not: userId },
      createdAt: { gte: startOfClubDayBefore(now, RECORDED_FOR_YOU_DAYS) },
      voidedAt: null,
    },
    select: MATCH_SELECT,
    orderBy: { createdAt: "desc" },
  });

  const seenAt = account.recordedForYouSeenAt;
  return {
    matches: rows.map((row) => toRecordedMatch(row, userId, playerId, now)),
    unseen: seenAt ? rows.filter((row) => row.createdAt > seenAt).length : rows.length,
  };
}

/** Records that the Account has seen the list as it was at `seenAt`. */
export async function markRecordedForYouSeen(userId: string, seenAt: Date): Promise<void> {
  await prisma.user.update({ where: { id: userId }, data: { recordedForYouSeenAt: seenAt } });
}
