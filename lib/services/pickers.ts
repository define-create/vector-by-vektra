// What the Stats and Matchups screens read before a Projection (#73): the
// viewer's recent opponents, offered as quick picks, and the Events they can
// choose from. Both read through a ScreenSource, so the demo can show them.

import type { ScreenSource } from "@/lib/screen-data/source";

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
