// What the screens offer to pick from (#73): the viewer's recent opponents
// and the Player picker before a Projection, and the Events on Stats and in
// Home's filter. All read through a ScreenSource, so the demo can show them.

import type { PlayerSearchRow, ScreenSource } from "@/lib/screen-data/source";

export interface RecentPlayer {
  id: string;
  displayName: string;
  rating: number;
  claimed: boolean;
  matchCount: number;
}

const MAX_RECENT = 8;

/**
 * The other Players of the viewer's recent Matches, once each, newest first,
 * at most 8. The Matchups screen leaves out Players who opted out of
 * Projections; Stats doesn't yet, as before #73.
 */
export async function recentOpponents(
  source: ScreenSource,
  myPlayerId: string,
  { skipOptedOut }: { skipOptedOut: boolean },
): Promise<RecentPlayer[]> {
  const participations = await source.recentMatchesWithPlayers(myPlayerId);

  const seen = new Set<string>();
  const opponents: RecentPlayer[] = [];

  for (const participation of participations) {
    for (const p of participation.match.participants) {
      if (p.playerId === myPlayerId) continue;
      if (skipOptedOut && p.player.optOutPredictions) continue;
      if (!seen.has(p.player.id) && opponents.length < MAX_RECENT) {
        seen.add(p.player.id);
        opponents.push({
          id: p.player.id,
          displayName: p.player.displayName,
          rating: p.player.rating,
          claimed: p.player.claimed,
          matchCount: p.player._count.matchParticipants,
        });
      }
    }
    if (opponents.length >= MAX_RECENT) break;
  }

  return opponents;
}

/**
 * The Events the viewer can pick, each once, the one with the latest Match
 * first. A Player sees the Events they played in; an admin sees every Event.
 */
export async function eventTags(
  source: ScreenSource,
  viewer: { isAdmin: boolean; playerId: string | null },
): Promise<string[]> {
  if (!viewer.isAdmin && !viewer.playerId) return [];
  const rows = await source.taggedMatches(viewer.isAdmin ? undefined : viewer.playerId!);

  return uniqueTags(rows);
}

/**
 * The last Event the Player played in, in this Club (#94): the Event of their
 * latest non-Void tagged Match. None for an Account with no Player.
 */
export async function lastEventPlayed(source: ScreenSource, playerId: string | null): Promise<string | null> {
  if (!playerId) return null;
  const [latest] = await source.taggedMatches(playerId);
  return latest?.tag ?? null;
}

/** The Events of the Matches this Account recorded, for Home's filter. */
export async function recordedEventTags(source: ScreenSource, userId: string): Promise<string[]> {
  return uniqueTags(await source.taggedMatchesRecordedBy(userId));
}

// Each Event once, in the order of its first Match in the list.
function uniqueTags(rows: { tag: string | null }[]): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const m of rows) {
    if (m.tag && !seen.has(m.tag)) {
      seen.add(m.tag);
      tags.push(m.tag);
    }
  }
  return tags;
}

export interface FoundPlayer {
  id: string;
  displayName: string;
  rating: number;
  claimed: boolean;
  optOutPredictions: boolean;
  matchCount: number;
  /** Their latest Match in the Club, to tell same-name Players apart (#80). */
  lastPlayed: { at: string; event: string | null } | null;
  /** In a merge review no Admin has decided yet: "Possible duplicate" (#80). */
  waitingMerge: boolean;
  lastMatchDate?: string | null;
  winPct?: number | null;
  playedWithMe: boolean;
}

/**
 * The Player picker: up to 10 of the open Club's Members whose name contains
 * the query (#80), marked when they've played with the viewer, with when they
 * last played and whether they're in a waiting merge review. With stats, also
 * their win rate and last Match's date.
 */
const found = (p: PlayerSearchRow) => ({
  id: p.id,
  displayName: p.displayName,
  rating: p.rating,
  claimed: p.claimed,
  optOutPredictions: p.optOutPredictions,
  matchCount: p._count.matchParticipants,
  lastPlayed: p.lastPlayed ? { at: p.lastPlayed.at.toISOString(), event: p.lastPlayed.event } : null,
  waitingMerge: p.waitingMerge,
});

export async function searchPlayers(
  source: ScreenSource,
  viewerUserId: string,
  { query, unclaimedOnly, includeStats }: { query: string; unclaimedOnly: boolean; includeStats: boolean },
): Promise<FoundPlayer[]> {
  if (!query) return [];

  if (!includeStats) {
    const players = await source.searchPlayers({ query, unclaimedOnly });
    const playedWith = await source.playedWithAccount(viewerUserId, players.map((p) => p.id));
    return players.map((p) => ({ ...found(p), playedWithMe: playedWith.has(p.id) }));
  }

  const players = await source.searchPlayersWithStats({ query, unclaimedOnly });
  const playedWith = await source.playedWithAccount(viewerUserId, players.map((p) => p.id));
  return players.map((p) => ({
    ...found(p),
    lastMatchDate: p.matchParticipants[0]?.match.matchDate.toISOString() ?? null,
    winPct: p.winPct ?? null,
    playedWithMe: playedWith.has(p.id),
  }));
}
