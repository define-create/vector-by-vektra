import { clubDayKey } from "@/lib/time/club-day";

type Games = { team1Score: number; team2Score: number }[];

/**
 * The Teams and score of a Match in one canonical form: each Team's Players
 * sorted, the Team with the lower first id listed first, and the scores turned
 * to follow it. Two Matches with the same Players in the same Teams and the
 * same result give the same value, whichever Team was listed first.
 */
export function canonicalTeamsAndScore(
  team1: [string, string],
  team2: [string, string],
  games: Games,
): { teams: string; scores: string } {
  const t1 = [...team1].sort();
  const t2 = [...team2].sort();
  const keepOrder = t1[0] <= t2[0];
  const [first, second] = keepOrder ? [t1, t2] : [t2, t1];
  const scores = games
    .map((g) => (keepOrder ? { a: g.team1Score, b: g.team2Score } : { a: g.team2Score, b: g.team1Score }))
    .sort((x, y) => x.a - y.a || x.b - y.b)
    .map((g) => `${g.a}-${g.b}`)
    .join(",");
  return { teams: `${first.join(",")};${second.join(",")}`, scores };
}

/**
 * The fingerprint stored on a Match, which the database keeps unique among
 * non-Void Matches so that two simultaneous saves of one Match can't both
 * succeed. It uses the Club Day of matchDate in the Club's time zone (#78),
 * the Founders Club's unless another is given, not the UTC date.
 */
export function computeMatchFingerprint(
  team1: [string, string],
  team2: [string, string],
  matchDate: Date,
  games: Games,
  timeZone?: string,
): string {
  const { teams, scores } = canonicalTeamsAndScore(team1, team2, games);
  return `${teams};${clubDayKey(matchDate, timeZone)};${scores}`;
}
