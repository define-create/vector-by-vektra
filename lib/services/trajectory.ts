// Match Statistics (Trajectory) for one Player (#73, moved from
// GET /api/trajectory): Ratings over time, win rate, record and points
// difference over a time range, from any ScreenSource.

import type { ScreenSource } from "@/lib/screen-data/source";
import type { TrajectoryData } from "@/components/trajectory/TrajectorySection";

export type Horizon = "10games" | "7days" | "30days";

export async function buildTrajectory(
  source: ScreenSource,
  userId: string,
  horizon: Horizon,
  now: Date = new Date(),
): Promise<TrajectoryData> {
  const myPlayer = await source.playerOfAccount(userId);

  if (!myPlayer) {
    return {
      ratingSeries: [],
      winRate: null,
      record: { wins: 0, losses: 0 },
      pointDifferential: 0,
    };
  }

  // -------------------------------------------------------------------------
  // Fetch match participations within the horizon
  // -------------------------------------------------------------------------

  const matchParticipations = await source.trajectoryMatches(
    myPlayer.id,
    horizon === "10games"
      ? { lastMatches: 10 }
      : { since: new Date(now.getTime() - (horizon === "7days" ? 7 : 30) * 24 * 60 * 60 * 1000) },
  );

  const sorted = [...matchParticipations].sort((a, b) => {
    const dateDiff = a.match.matchDate.getTime() - b.match.matchDate.getTime();
    if (dateDiff !== 0) return dateDiff;
    return a.match.createdAt.getTime() - b.match.createdAt.getTime();
  });

  // -------------------------------------------------------------------------
  // Fetch rating snapshots for the same matches
  // -------------------------------------------------------------------------

  const matchIds = sorted.map((p) => p.matchId);

  const snapshots = await source.ratingsAfter(myPlayer.id, matchIds);

  const snapshotByMatchId = new Map(snapshots.map((s) => [s.matchId, s]));

  // -------------------------------------------------------------------------
  // Build ratingSeries and compute record / point differential
  // -------------------------------------------------------------------------

  let wins = 0;
  let losses = 0;
  let pointDifferential = 0;
  const ratingSeries: { matchDate: string; rating: number }[] = [];

  for (const participation of sorted) {
    const match = participation.match;
    const myTeam = participation.team;

    // Determine win/loss from game scores
    let t1Wins = 0;
    let t2Wins = 0;
    let myPoints = 0;
    let theirPoints = 0;

    for (const g of match.games) {
      if (g.team1Score > g.team2Score) t1Wins++;
      else if (g.team2Score > g.team1Score) t2Wins++;

      if (myTeam === 1) {
        myPoints += g.team1Score;
        theirPoints += g.team2Score;
      } else {
        myPoints += g.team2Score;
        theirPoints += g.team1Score;
      }
    }

    const myTeamWon = myTeam === 1 ? t1Wins > t2Wins : t2Wins > t1Wins;
    if (myTeamWon) wins++;
    else losses++;

    pointDifferential += myPoints - theirPoints;

    // Rating series: use snapshot rating if available, else current player rating
    const snap = snapshotByMatchId.get(match.id);
    if (snap) {
      ratingSeries.push({
        matchDate: match.matchDate.toISOString(),
        rating: snap.rating,
      });
    }
  }

  const totalGames = wins + losses;
  const winRate = totalGames > 0 ? wins / totalGames : null;

  return {
    ratingSeries,
    winRate,
    record: { wins, losses },
    pointDifferential,
  };
}
