import type { HomeParticipation } from "@/lib/screen-data/source";
import type { LastMatch } from "@/lib/services/command";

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
