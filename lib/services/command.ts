/**
 * Command screen data service.
 * Called directly by the Command Server Component (no HTTP round-trip).
 * The /api/command route also uses this for client-side callers.
 */

import { unstable_cache } from "next/cache";
import { startOfClubDay } from "@/lib/time/club-day";
import { toEditableMatch, type EditableMatch } from "@/lib/services/editable-matches";
import { databaseSourceFor } from "@/lib/screen-data/database";
import { prisma } from "@/lib/db";
import { openClubIdOf } from "@/lib/services/open-club";
import type { HomeParticipation, ScreenSource } from "@/lib/screen-data/source";
import { computeCI } from "@/lib/metrics/compounding-index";
import { computeDriftScore } from "@/lib/metrics/drift-score";
import { computeUpcomingProbability } from "@/lib/metrics/upcoming-probability";

export interface LastMatch {
  id: string;
  matchDate: string;
  outcome: "win" | "loss";
  partnerName: string;
  partnerId: string;
  opponentNames: string[];
  opponentIds: string[];
  score: string;
  tag: string | null;
  ratingDelta: number | null;
}

export interface CommunityStats {
  avg: number;
  min: number;
  max: number;
}

export interface CommandFilter {
  from?: Date;
  to?: Date;
  tag?: string;
}

export interface CommandData {
  hasPlayer: boolean;
  emailVerified: boolean;
  userDisplayName: string;
  myPlayerId: string | null;
  myPlayerDisplayName: string | null;
  rating: number | null;
  winPct: number | null;
  compoundingIndex: number | null;
  driftScore: number | null;
  recentMatchHistory: LastMatch[];
  /** The Matches the user recorded today (club time) and can still fix, newest first. */
  editableMatches: EditableMatch[];
  upcomingProbability: number | null;
  communityStats: CommunityStats | null;
  ratingHistory: { date: string; rating: number; outcome: "win" | "loss" }[];
  driverHistory: {
    winRateHistory: number[];
    ciHistory: number[];
    driftHistory: number[];
  };
  driverDeltas: {
    winRateDelta: number | null;
    ciDelta: number | null;
    driftDelta: number | null;
  };
  dominantDriver: "winRate" | "ci" | "drift" | null;
}

/** Home's data for an Account, read through a ScreenSource (#73). */
export async function buildCommandData(
  source: ScreenSource,
  userId: string,
  filter?: CommandFilter,
): Promise<CommandData> {
  const empty: Omit<CommandData, "hasPlayer" | "emailVerified" | "userDisplayName"> = {
    myPlayerId: null,
    myPlayerDisplayName: null,
    rating: null,
    winPct: null,
    compoundingIndex: null,
    driftScore: null,
    recentMatchHistory: [],
    editableMatches: [],
    upcomingProbability: null,
    communityStats: null,
    ratingHistory: [],
    driverHistory: { winRateHistory: [], ciHistory: [], driftHistory: [] },
    driverDeltas: { winRateDelta: null, ciDelta: null, driftDelta: null },
    dominantDriver: null,
  };

  const [myPlayer, userRecord] = await Promise.all([
    source.playerOfAccount(userId),
    source.accountSummary(userId),
  ]);

  const emailVerified = userRecord?.emailVerifiedAt != null;
  const userDisplayName = userRecord?.displayName ?? "";

  if (!myPlayer) return { ...empty, hasPlayer: false, emailVerified, userDisplayName };

  const now = new Date();
  // Matches recorded today (club time) can still be fixed by their Recorder.
  const startOfToday = startOfClubDay(now);

  const [
    allFilteredParticipants,
    filteredSnapshots,
    editableMatchRows,
    recentOpponentParticipants,
    statsRow,
  ] = await Promise.all([
    // Win % and Match history (filtered)
    source.homeMatches(myPlayer.id, filter),
    // CI + Drift: up to 20 most recent snapshots in the window
    source.homeSnapshots(myPlayer.id, filter),
    // Editable Matches: always unfiltered (every Match recorded today, club time)
    source.matchesRecordedSince(userId, startOfToday),
    // Upcoming probability: always unfiltered (recent opponents, forward-looking)
    source.recentMatchesWithRatings(myPlayer.id),
    // Community stats (populated by recompute)
    source.communityStats(),
  ]);

  const filteredMatches = allFilteredParticipants;
  // Recent Performance's dots use up to 20; Recent Matches shows the newest 5 of them.
  const historyParticipants = allFilteredParticipants.slice(0, 20);

  // Win % — all matches in the filter window (no date cap when unfiltered)
  let wins = 0;
  let losses = 0;

  for (const participation of filteredMatches) {
    const match = participation.match;
    const myTeam = participation.team;
    let t1Wins = 0;
    let t2Wins = 0;
    for (const g of match.games) {
      if (g.team1Score > g.team2Score) t1Wins++;
      else if (g.team2Score > g.team1Score) t2Wins++;
    }
    if (myTeam === 1 ? t1Wins > t2Wins : t2Wins > t1Wins) wins++;
    else losses++;
  }

  const totalGames = wins + losses;
  const winPct = totalGames > 0 ? wins / totalGames : null;

  // Rating delta per match — diff between consecutive snapshot ratings (chronological order)
  const snapshotRatingByMatchId = new Map<string, number>();
  for (const p of historyParticipants) {
    const snap = p.match.ratingSnapshots[0];
    if (snap) snapshotRatingByMatchId.set(p.match.id, snap.rating);
  }
  const histAsc = [...historyParticipants].sort((a, b) => {
    const dateDiff = a.match.matchDate.getTime() - b.match.matchDate.getTime();
    if (dateDiff !== 0) return dateDiff;
    return a.match.createdAt.getTime() - b.match.createdAt.getTime();
  });
  // ratingHistory — chronological, from histAsc + snapshotRatingByMatchId
  const ratingHistory: CommandData["ratingHistory"] = histAsc
    .map((p) => {
      const snap = snapshotRatingByMatchId.get(p.match.id);
      if (snap == null) return null;
      const myTeam = p.team;
      let t1w = 0, t2w = 0;
      for (const g of p.match.games) {
        if (g.team1Score > g.team2Score) t1w++;
        else if (g.team2Score > g.team1Score) t2w++;
      }
      const won = myTeam === 1 ? t1w > t2w : t2w > t1w;
      return { date: p.match.matchDate.toISOString(), rating: snap, outcome: (won ? "win" : "loss") as "win" | "loss" };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  // Match history: the newest 20, each with its Rating change from the Match before it.
  const recentMatchHistory = matchRowsOf(allFilteredParticipants, myPlayer.id).slice(0, 20);

  // CI + Drift — computed from filtered snapshots
  const snapsAsc = [...filteredSnapshots].sort(
    (a, b) => a.matchDate.getTime() - b.matchDate.getTime(),
  );
  const ciSnapshots = snapsAsc.map((s) => ({
    playerId: s.playerId,
    matchId: s.matchId,
    matchDate: s.matchDate,
    rating: s.rating,
    effectiveK: s.effectiveK,
    expectedScore: s.expectedScore,
    runId: s.runId,
  }));
  const driftActuals: number[] = ciSnapshots.map((_, i) => {
    if (i === 0) return 0;
    const delta = ciSnapshots[i]!.rating - ciSnapshots[i - 1]!.rating;
    return delta > 0 ? 1 : 0;
  });

  const compoundingIndex = ciSnapshots.length >= 2 ? computeCI(ciSnapshots) : null;
  const driftScore = ciSnapshots.length >= 1 ? computeDriftScore(ciSnapshots, driftActuals) : null;

  // Driver history — sliding windows for sparklines
  const winRateHistory: number[] = [];
  for (let i = 4; i <= Math.min(9, histAsc.length - 1); i++) {
    const window = histAsc.slice(i - 4, i + 1);
    let wWins = 0;
    for (const p of window) {
      const myTeam = p.team;
      let t1w = 0, t2w = 0;
      for (const g of p.match.games) {
        if (g.team1Score > g.team2Score) t1w++;
        else if (g.team2Score > g.team1Score) t2w++;
      }
      if (myTeam === 1 ? t1w > t2w : t2w > t1w) wWins++;
    }
    winRateHistory.push(wWins / 5);
  }

  const ciHistoryArr: number[] = [];
  if (snapsAsc.length >= 10) {
    for (let i = 9; i <= Math.min(19, snapsAsc.length - 1); i += 2) {
      const windowSnaps = ciSnapshots.slice(i - 9, i + 1);
      ciHistoryArr.push(computeCI(windowSnaps));
    }
  }

  const driftHistoryArr: number[] = [];
  if (snapsAsc.length >= 10) {
    for (let i = 9; i <= Math.min(19, snapsAsc.length - 1); i += 2) {
      const windowSnaps = ciSnapshots.slice(i - 9, i + 1);
      const windowActuals = windowSnaps.map((s, j) =>
        j === 0 ? 0 : (windowSnaps[j]!.rating > windowSnaps[j - 1]!.rating ? 1 : 0),
      );
      driftHistoryArr.push(computeDriftScore(windowSnaps, windowActuals));
    }
  }

  const driverHistory: CommandData["driverHistory"] = {
    winRateHistory,
    ciHistory: ciHistoryArr,
    driftHistory: driftHistoryArr,
  };

  // Driver deltas
  const winRateDelta =
    winRateHistory.length >= 2
      ? winRateHistory[winRateHistory.length - 1]! - winRateHistory[winRateHistory.length - 2]!
      : null;
  const ciDelta =
    ciHistoryArr.length >= 2
      ? ciHistoryArr[ciHistoryArr.length - 1]! - ciHistoryArr[ciHistoryArr.length - 2]!
      : null;
  const driftDelta =
    driftHistoryArr.length >= 2
      ? driftHistoryArr[driftHistoryArr.length - 1]! - driftHistoryArr[driftHistoryArr.length - 2]!
      : null;
  const driverDeltas: CommandData["driverDeltas"] = { winRateDelta, ciDelta, driftDelta };

  // Dominant driver
  let dominantDriver: CommandData["dominantDriver"] = null;
  if (winRateDelta !== null || ciDelta !== null || driftDelta !== null) {
    const absWR = winRateDelta !== null ? Math.abs(winRateDelta * 100) : 0;
    const absCI = ciDelta !== null ? Math.abs(ciDelta) : 0;
    const absDrift = driftDelta !== null ? Math.abs(driftDelta) : 0;
    if (absWR >= absCI && absWR >= absDrift) dominantDriver = "winRate";
    else if (absCI >= absDrift) dominantDriver = "ci";
    else dominantDriver = "drift";
  }

  // Editable Matches — always unfiltered
  const editableMatches = editableMatchRows.map(toEditableMatch);

  // Upcoming probability — always unfiltered (forward-looking)
  const recentOpponents: { id: string; rating: number }[] = [];
  for (const participation of recentOpponentParticipants) {
    const myTeam = participation.team;
    for (const p of participation.match.participants) {
      if (p.team !== myTeam && p.playerId !== myPlayer.id) {
        recentOpponents.push({ id: p.playerId, rating: p.player.rating });
      }
    }
  }
  const upcomingProbability = computeUpcomingProbability(myPlayer.rating, recentOpponents);

  // Community stats — always unfiltered
  let communityStats: CommunityStats | null = null;
  if (statsRow && statsRow.totalCount >= 3) {
    communityStats = {
      avg: statsRow.avgRating,
      min: statsRow.minRating,
      max: statsRow.maxRating,
    };
  }

  return {
    hasPlayer: true,
    emailVerified,
    userDisplayName,
    myPlayerId: myPlayer.id,
    myPlayerDisplayName: myPlayer.displayName,
    rating: myPlayer.rating,
    winPct,
    compoundingIndex,
    driftScore,
    recentMatchHistory,
    editableMatches,
    upcomingProbability,
    communityStats,
    ratingHistory,
    driverHistory,
    driverDeltas,
    dominantDriver,
  };
}

/**
 * A Player's Matches as Match rows, in the order given (newest first), each with its Rating change:
 * its snapshot less the one from the Player's Match before it in the list, by date and then by when
 * it was recorded. Home's Recent Matches and Your Matches (#138) both draw them, so a Match shows
 * the same change in each.
 */
export function matchRowsOf(participations: HomeParticipation[], myPlayerId: string): LastMatch[] {
  const asc = [...participations].sort(
    (a, b) =>
      a.match.matchDate.getTime() - b.match.matchDate.getTime() ||
      a.match.createdAt.getTime() - b.match.createdAt.getTime(),
  );
  const ratingDeltaByMatchId = new Map<string, number | null>();
  let prev: number | null = null;
  for (const p of asc) {
    const curr = p.match.ratingSnapshots[0]?.rating ?? null;
    if (curr == null) {
      ratingDeltaByMatchId.set(p.match.id, null);
      continue;
    }
    ratingDeltaByMatchId.set(p.match.id, prev != null ? curr - prev : null);
    prev = curr;
  }

  return participations.map((participation) => {
    const match = participation.match;
    const myTeam = participation.team;

    let t1Wins = 0;
    let t2Wins = 0;
    for (const g of match.games) {
      if (g.team1Score > g.team2Score) t1Wins++;
      else if (g.team2Score > g.team1Score) t2Wins++;
    }
    const myTeamWon = myTeam === 1 ? t1Wins > t2Wins : t2Wins > t1Wins;

    const partner = match.participants.find((p) => p.team === myTeam && p.player.id !== myPlayerId);
    const opponentParticipants = match.participants.filter((p) => p.team !== myTeam);
    const gameScores = [...match.games]
      .sort((a, b) => a.gameOrder - b.gameOrder)
      .map((g) => (myTeam === 1 ? `${g.team1Score}–${g.team2Score}` : `${g.team2Score}–${g.team1Score}`))
      .join(", ");

    return {
      id: match.id,
      matchDate: match.matchDate.toISOString(),
      outcome: myTeamWon ? "win" : "loss",
      partnerName: partner?.player.displayName ?? "Unknown",
      partnerId: partner?.player.id ?? "",
      opponentNames: opponentParticipants.map((p) => p.player.displayName),
      opponentIds: opponentParticipants.map((p) => p.player.id),
      score: gameScores,
      tag: match.tag ?? null,
      ratingDelta: ratingDeltaByMatchId.get(match.id) ?? null,
    };
  });
}

const _cacheMap = new Map<string, (filter?: CommandFilter) => Promise<CommandData>>();

function _getCommandDataCached(userId: string, clubId: string): (filter?: CommandFilter) => Promise<CommandData> {
  const key = `${userId}:${clubId}`;
  if (!_cacheMap.has(key)) {
    _cacheMap.set(
      key,
      unstable_cache(
        (filter?: CommandFilter) => buildCommandData(databaseSourceFor(clubId), userId, filter),
        [`command-data:${key}`],
        {
          tags: ["command-data", `command-data:${userId}`],
          revalidate: 300, // 5-minute fallback in case tag-based invalidation misses
        }
      )
    );
  }
  return _cacheMap.get(key)!;
}

/** Home's data in the Account's open Club (#79). */
export async function getCommandData(userId: string, filter?: CommandFilter): Promise<CommandData> {
  return _getCommandDataCached(userId, await openClubIdOf(prisma, userId))(filter);
}
