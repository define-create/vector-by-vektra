/**
 * Events service — leaderboard ranking algorithm and match data assembly.
 * Used by GET /api/events and GET /api/admin/tournament.
 */

import { unstable_cache } from "next/cache";
import { databaseSourceFor } from "@/lib/screen-data/database";
import type { ScreenSource } from "@/lib/screen-data/source";
import type { ShownBadge } from "@/lib/services/honours";

// ---------------------------------------------------------------------------
// Public interfaces
// ---------------------------------------------------------------------------

export interface EventPlayer {
  id: string;
  displayName: string;
  rating: number;
  wins: number;
  losses: number;
  rank: number;
  tied: boolean; // true when another player shares this rank
  /** The Badges they show in this Club, in the list's order (#90). */
  badges?: ShownBadge[];
}

export interface EventMatch {
  id: string;
  matchDate: string; // ISO string
  team1Names: string[];
  team2Names: string[];
  team1Won: boolean;
  score: string; // e.g. "11–6, 9–11, 11–8"
  /** Added per Account by GET /api/events: only a Match's Players and Recorder are told. */
  disputed?: boolean;
}

export interface EventData {
  leaderboard: EventPlayer[];
  matches: EventMatch[];
}

// ---------------------------------------------------------------------------
// Internal types
// ---------------------------------------------------------------------------

interface GameRow {
  team1Score: number;
  team2Score: number;
}

interface ParticipantRow {
  playerId: string;
  team: number;
  player: {
    displayName: string;
  };
}

export interface MatchRow {
  id: string;
  matchDate: Date;
  participants: ParticipantRow[];
  games: GameRow[];
}

export interface PlayerEntry {
  id: string;
  displayName: string;
  rating: number;
  wins: number;
  losses: number;
}

// ---------------------------------------------------------------------------
// computeTeam1Won — exported for tests
// ---------------------------------------------------------------------------

export function computeTeam1Won(games: GameRow[]): boolean {
  const team1GameWins = games.filter((g) => g.team1Score > g.team2Score).length;
  const team2GameWins = games.filter((g) => g.team2Score > g.team1Score).length;
  return team1GameWins > team2GameWins;
}

// ---------------------------------------------------------------------------
// Ranking helpers
// ---------------------------------------------------------------------------

/**
 * Among a group of players tied on wins, apply H2H tiebreakers and return
 * sub-groups in order (each sub-group contains players that are still tied).
 *
 * Step 2: H2H wins — count encounters where player A's team beat player B's
 *         team (only matches where A and B were on opposite teams count).
 * Step 3: H2H point differential — net points scored vs conceded across all
 *         H2H matches between tied players.
 * Step 4: Rating — see byRating, applied by rankPlayers to each sub-group.
 */
function breakTie(group: PlayerEntry[], matches: MatchRow[]): PlayerEntry[][] {
  if (group.length <= 1) return [group];

  const groupIds = new Set(group.map((p) => p.id));
  const h2hWins = new Map<string, number>(group.map((p) => [p.id, 0]));
  const h2hPointDiff = new Map<string, number>(group.map((p) => [p.id, 0]));

  for (const match of matches) {
    const team1Ids = match.participants
      .filter((p) => p.team === 1)
      .map((p) => p.playerId);
    const team2Ids = match.participants
      .filter((p) => p.team === 2)
      .map((p) => p.playerId);

    // Group members on each team
    const group1 = team1Ids.filter((id) => groupIds.has(id));
    const group2 = team2Ids.filter((id) => groupIds.has(id));

    // Only count matches with group members on both teams (direct opposition)
    if (group1.length === 0 || group2.length === 0) continue;

    const team1Won = computeTeam1Won(match.games);
    const totalTeam1 = match.games.reduce((s, g) => s + g.team1Score, 0);
    const totalTeam2 = match.games.reduce((s, g) => s + g.team2Score, 0);

    for (const id of group1) {
      if (team1Won) h2hWins.set(id, (h2hWins.get(id) ?? 0) + 1);
      h2hPointDiff.set(id, (h2hPointDiff.get(id) ?? 0) + totalTeam1 - totalTeam2);
    }
    for (const id of group2) {
      if (!team1Won) h2hWins.set(id, (h2hWins.get(id) ?? 0) + 1);
      h2hPointDiff.set(id, (h2hPointDiff.get(id) ?? 0) + totalTeam2 - totalTeam1);
    }
  }

  // Sort by H2H wins desc, then point diff desc
  const sorted = [...group].sort((a, b) => {
    const wDiff = (h2hWins.get(b.id) ?? 0) - (h2hWins.get(a.id) ?? 0);
    if (wDiff !== 0) return wDiff;
    return (h2hPointDiff.get(b.id) ?? 0) - (h2hPointDiff.get(a.id) ?? 0);
  });

  // Collect into sub-groups of still-tied players
  const subGroups: PlayerEntry[][] = [];
  let i = 0;
  while (i < sorted.length) {
    let j = i + 1;
    while (
      j < sorted.length &&
      (h2hWins.get(sorted[j]!.id) ?? 0) === (h2hWins.get(sorted[i]!.id) ?? 0) &&
      (h2hPointDiff.get(sorted[j]!.id) ?? 0) === (h2hPointDiff.get(sorted[i]!.id) ?? 0)
    ) {
      j++;
    }
    subGroups.push(sorted.slice(i, j));
    i = j;
  }

  return subGroups;
}

/**
 * Players still level after Head-to-Head, split by Rating, higher first. A Podium is for Players,
 * not Teams: partners who played every Match together have the same wins and never met, so only
 * Rating can split them. Ratings are compared as shown, in whole numbers; the same shown Rating
 * stays a shared place.
 */
function byRating(level: PlayerEntry[]): PlayerEntry[][] {
  const shown = (p: PlayerEntry) => Math.round(p.rating);
  const sorted = [...level].sort((a, b) => shown(b) - shown(a));
  const subGroups: PlayerEntry[][] = [];
  for (const p of sorted) {
    const last = subGroups.at(-1);
    if (last && shown(last[0]!) === shown(p)) last.push(p);
    else subGroups.push([p]);
  }
  return subGroups;
}

/**
 * Assign ranks to all players.
 * Primary sort: wins descending.
 * Tiebreakers: H2H wins → H2H point diff → Rating → persistent tie (shared rank).
 * Dense ranks: each distinct finishing level is one rank below the level
 * above it, however many players share that level — three tied 2nds means
 * the next player is 3rd (1, 2, 2, 2, 3), so the podium always has a Bronze.
 */
export function rankPlayers(players: PlayerEntry[], matches: MatchRow[]): EventPlayer[] {
  if (players.length === 0) return [];

  // Sort by wins descending
  const sorted = [...players].sort((a, b) => b.wins - a.wins);

  const ranked: Omit<EventPlayer, "tied">[] = [];
  let rank = 1;
  let i = 0;

  while (i < sorted.length) {
    // Find group with same wins count
    let j = i + 1;
    while (j < sorted.length && sorted[j]!.wins === sorted[i]!.wins) j++;
    const group = sorted.slice(i, j);

    // Apply H2H, then Rating; each still-tied sub-group is one finishing level
    for (const level of breakTie(group, matches).flatMap(byRating)) {
      for (const p of level) {
        ranked.push({ ...p, rank });
      }
      rank++;
    }

    i = j;
  }

  const playersPerRank = new Map<number, number>();
  for (const p of ranked) {
    playersPerRank.set(p.rank, (playersPerRank.get(p.rank) ?? 0) + 1);
  }
  return ranked.map((p) => ({ ...p, tied: (playersPerRank.get(p.rank) ?? 0) > 1 }));
}

// ---------------------------------------------------------------------------
// getEventData — main export
// ---------------------------------------------------------------------------

/**
 * An Event's Leaderboard and Matches, from any ScreenSource (#73): the
 * database for real Clubs, invented data for the demo.
 */
export async function buildEventData(source: ScreenSource, tag: string): Promise<EventData> {
  // All Matches for this tag that aren't Void
  const matches: MatchRow[] = await source.eventMatches(tag);

  // Build win/loss counts per player
  const playerMap = new Map<
    string,
    { id: string; displayName: string; rating: number; wins: number; losses: number }
  >();

  // We also need current ratings — collect all player IDs first
  const allPlayerIds = new Set<string>();
  for (const match of matches) {
    for (const p of match.participants) {
      allPlayerIds.add(p.playerId);
    }
  }

  // Fetch current ratings for all participants
  const playerRecords = await source.playerRatings([...allPlayerIds]);
  const ratingMap = new Map(playerRecords.map((p) => [p.id, p.rating]));

  // Process each match
  for (const match of matches) {
    const team1Won = computeTeam1Won(match.games);

    const team1Ids = match.participants
      .filter((p) => p.team === 1)
      .map((p) => p.playerId);
    const team2Ids = match.participants
      .filter((p) => p.team === 2)
      .map((p) => p.playerId);

    for (const p of match.participants) {
      if (!playerMap.has(p.playerId)) {
        playerMap.set(p.playerId, {
          id: p.playerId,
          displayName: p.player.displayName,
          rating: ratingMap.get(p.playerId) ?? 1000,
          wins: 0,
          losses: 0,
        });
      }
    }

    for (const id of team1Ids) {
      const entry = playerMap.get(id);
      if (entry) {
        if (team1Won) entry.wins++;
        else entry.losses++;
      }
    }
    for (const id of team2Ids) {
      const entry = playerMap.get(id);
      if (entry) {
        if (!team1Won) entry.wins++;
        else entry.losses++;
      }
    }
  }

  const playerEntries = [...playerMap.values()];
  const badges = await source.badgesShown(playerEntries.map((p) => p.id));
  const leaderboard = rankPlayers(playerEntries, matches).map((p) => ({ ...p, badges: badges.get(p.id) ?? [] }));

  // Build match list (already sorted desc by matchDate from DB query)
  const matchList: EventMatch[] = matches.map((match) => {
    const team1Participants = match.participants
      .filter((p) => p.team === 1)
      .map((p) => p.player.displayName);
    const team2Participants = match.participants
      .filter((p) => p.team === 2)
      .map((p) => p.player.displayName);

    const score = match.games
      .map((g) => `${g.team1Score}\u2013${g.team2Score}`)
      .join(", ");

    return {
      id: match.id,
      matchDate: match.matchDate.toISOString(),
      team1Names: team1Participants,
      team2Names: team2Participants,
      team1Won: computeTeam1Won(match.games),
      score,
    };
  });

  return { leaderboard, matches: matchList };
}

/** An Event's Leaderboard and Matches in a Club, from the database, cached for 60 seconds. */
export const getEventData = unstable_cache(
  async (clubId: string, tag: string): Promise<EventData> => buildEventData(databaseSourceFor(clubId), tag),
  ["event-data"],
  {
    tags: ["event"],
    revalidate: 60, // 60-second fallback
  }
);
