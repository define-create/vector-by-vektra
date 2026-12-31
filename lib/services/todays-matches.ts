/**
 * Today's Matches (#146): the Matches an Account recorded this Club Day under an Event, or under
 * No Event, that it can still Edit, newest first. Enter Match's Today sheet lists them and its
 * top line counts them. They are the same Matches the Event sheet offers to move (#39).
 */

import type { PrismaClient } from "@/app/generated/prisma/client";
import { resultText, resultTextFrom } from "@/lib/dispute";
import { todaysMatches, type EventClub } from "@/lib/services/event-choice";

export interface TodaysMatch {
  id: string;
  /** From the Recorder's side when they played: "Riley & Kit lost to Max & Ash 9–11". */
  result: string;
  /** ISO time it was recorded. */
  recordedAt: string;
}

type Db = Pick<PrismaClient, "match" | "player">;

export async function listTodaysMatches(
  db: Db,
  name: string | null,
  now: Date,
  club: EventClub,
  userId: string,
): Promise<TodaysMatch[]> {
  const [rows, player] = await Promise.all([
    db.match.findMany({
      where: todaysMatches(name, now, club, userId),
      include: {
        participants: { select: { playerId: true, team: true, player: { select: { displayName: true } } }, orderBy: { id: "asc" } },
        games: { select: { gameOrder: true, team1Score: true, team2Score: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    db.player.findFirst({ where: { userId, deletedAt: null }, select: { id: true } }),
  ]);
  return rows.map((row) => {
    // The Recorder first in their Team, and their Team first; the winners first if they didn't play.
    const isYou = (p: { playerId: string }) => p.playerId === player?.id;
    const byYou = [...row.participants].sort((a, b) => Number(isYou(b)) - Number(isYou(a)));
    const team = (n: number) => byYou.filter((p) => p.team === n).map((p) => p.player.displayName);
    const games = [...row.games].sort((a, b) => a.gameOrder - b.gameOrder);
    const yours = row.participants.find(isYou)?.team;
    const result = yours === 1 || yours === 2 ? resultTextFrom(yours, team(1), team(2), games) : resultText(team(1), team(2), games);
    return { id: row.id, result, recordedAt: row.createdAt.toISOString() };
  });
}
