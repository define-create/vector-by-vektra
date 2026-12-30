/**
 * Your Matches (#138): every Match Home's Recent Matches draws from, newest first, opened by See all.
 * The page asks for how many to show: 30 at first, then 30 more each time Show more is tapped.
 */

import { databaseSourceFor } from "@/lib/screen-data/database";
import { prisma } from "@/lib/db";
import { openClubIdOf } from "@/lib/services/open-club";
import type { ScreenSource } from "@/lib/screen-data/source";
import type { LastMatch } from "@/lib/services/command";
import { matchRowsOf } from "@/lib/services/match-rows";
import { correctionWindowEnd } from "@/lib/correction-window";
import type { EditWindow } from "@/lib/match-marks";
import { startOfClubDay } from "@/lib/time/club-day";

/** The most Matches Your Matches will show, however many it's asked for. */
export const MOST_SHOWN = 3000;

export interface YourMatches {
  /** The newest Matches, as many as are shown, newest first. */
  matches: LastMatch[];
  /** Whether there are older Matches still to show. */
  hasMore: boolean;
  /** The Matches the Account recorded today, with when each one's window closes, for the Edit mark (#140). */
  recordedToday: EditWindow[];
}

/** The newest `asked` of an Account's Matches, up to the most it shows, read through a ScreenSource. */
export async function buildYourMatches(source: ScreenSource, userId: string, asked: number): Promise<YourMatches> {
  const shown = Math.min(asked, MOST_SHOWN);
  const player = await source.playerOfAccount(userId);
  if (!player) return { matches: [], hasMore: false, recordedToday: [] };
  const [participations, recorded] = await Promise.all([
    source.homeMatches(player.id),
    source.matchesRecordedSince(userId, startOfClubDay(new Date())),
  ]);
  // Every Match, so the oldest one shown still gets its change from the Match before it.
  const rows = matchRowsOf(participations, player.id);
  return {
    matches: rows.slice(0, shown),
    // At the most it shows, there's no more to ask for, so Show more goes.
    hasMore: rows.length > shown && shown < MOST_SHOWN,
    recordedToday: recorded.map((m) => ({ id: m.id, expiresAt: correctionWindowEnd(m.createdAt).toISOString() })),
  };
}

/**
 * The Account's rows for these Matches, newest first, each with the same change as everywhere
 * else. Home reads it for a marked Match older than the ones it loads (#140); a Match they didn't
 * play in has no row.
 */
export async function buildMatchRowsWithIds(source: ScreenSource, userId: string, ids: readonly string[]): Promise<LastMatch[]> {
  const player = ids.length ? await source.playerOfAccount(userId) : null;
  if (!player) return [];
  return matchRowsOf(await source.homeMatches(player.id), player.id).filter((m) => ids.includes(m.id));
}

/** The Account's rows for these Matches in their open Club. */
export async function getMatchRowsWithIds(userId: string, ids: readonly string[]): Promise<LastMatch[]> {
  if (!ids.length) return [];
  return buildMatchRowsWithIds(databaseSourceFor(await openClubIdOf(prisma, userId)), userId, ids);
}

/** Your Matches in the Account's open Club. */
export async function getYourMatches(userId: string, shown: number): Promise<YourMatches> {
  return buildYourMatches(databaseSourceFor(await openClubIdOf(prisma, userId)), userId, shown);
}
