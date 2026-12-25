// What a new Player's Home shows of their Club (#71), so it's never empty:
// the Leaderboard of the Club's latest Event and its most recent Matches.
// Everything here is real; the examples are elsewhere and labelled. It reads
// through a ScreenSource (#73), so the demo can show its own Club the same way.

import { buildEventData, computeTeam1Won, type EventPlayer } from "@/lib/services/events";
import { databaseSourceFor } from "@/lib/screen-data/database";
import type { ScreenSource } from "@/lib/screen-data/source";

const RECENT_MATCHES = 5;
const LEADERBOARD_TOP = 5;

export interface ClubMatch {
  id: string;
  matchDate: string; // ISO
  winners: string[];
  losers: string[];
  score: string; // the winners' points first, e.g. "11–7"
}

export interface ClubHome {
  latestEvent: { name: string; date: string; leaderboard: EventPlayer[] } | null;
  recentMatches: ClubMatch[];
}

export async function getClubHome(clubId: string, source: ScreenSource = databaseSourceFor(clubId)): Promise<ClubHome> {
  const [matches, latest] = await Promise.all([
    source.recentClubMatches(clubId, RECENT_MATCHES),
    source.latestClubEvent(clubId),
  ]);

  const recentMatches = matches.map((m): ClubMatch => {
    const team1Won = computeTeam1Won(m.games);
    const names = (team: number) => m.participants.filter((p) => p.team === team).map((p) => p.player.displayName);
    return {
      id: m.id,
      matchDate: m.matchDate.toISOString(),
      winners: names(team1Won ? 1 : 2),
      losers: names(team1Won ? 2 : 1),
      score: m.games
        .map((g) => (team1Won ? `${g.team1Score}–${g.team2Score}` : `${g.team2Score}–${g.team1Score}`))
        .join(", "),
    };
  });

  let latestEvent: ClubHome["latestEvent"] = null;
  if (latest) {
    const { leaderboard } = await buildEventData(source, latest.tag);
    latestEvent = {
      name: latest.tag,
      date: latest.matchDate.toISOString(),
      leaderboard: leaderboard.slice(0, LEADERBOARD_TOP),
    };
  }

  return { latestEvent, recentMatches };
}
