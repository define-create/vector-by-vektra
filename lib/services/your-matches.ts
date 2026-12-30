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

/** The most Matches Your Matches will show, however many it's asked for. */
export const MOST_SHOWN = 3000;

export interface YourMatches {
  /** The newest Matches, as many as are shown, newest first. */
  matches: LastMatch[];
  /** Whether there are older Matches still to show. */
  hasMore: boolean;
}

/** The newest `asked` of an Account's Matches, up to the most it shows, read through a ScreenSource. */
export async function buildYourMatches(source: ScreenSource, userId: string, asked: number): Promise<YourMatches> {
  const shown = Math.min(asked, MOST_SHOWN);
  const player = await source.playerOfAccount(userId);
  if (!player) return { matches: [], hasMore: false };
  // Every Match, so the oldest one shown still gets its change from the Match before it.
  const rows = matchRowsOf(await source.homeMatches(player.id), player.id);
  // At the most it shows, there's no more to ask for, so Show more goes.
  return { matches: rows.slice(0, shown), hasMore: rows.length > shown && shown < MOST_SHOWN };
}

/** Your Matches in the Account's open Club. */
export async function getYourMatches(userId: string, shown: number): Promise<YourMatches> {
  return buildYourMatches(databaseSourceFor(await openClubIdOf(prisma, userId)), userId, shown);
}
