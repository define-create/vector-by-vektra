// A Club at a glance, for the Demo's Home (#71, #74): the Leaderboard of the
// Club's latest Event and its most recent Matches; and a New Player's last
// Event, for their Home (#95). It reads through a ScreenSource (#73), so the
// Demo can show its own Club the same way.

import { buildEventData, computeTeam1Won, type EventPlayer } from "@/lib/services/events";
import { databaseSourceFor } from "@/lib/screen-data/database";
import type { ScreenSource } from "@/lib/screen-data/source";
import { lastEventPlayed } from "@/lib/services/pickers";

const RECENT_MATCHES_SHOWN = 5;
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
    source.recentClubMatches(clubId, RECENT_MATCHES_SHOWN),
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

export interface LastEvent {
  name: string;
  date: string; // ISO, of the Event's latest Match
  /** How many of the Event's Matches they played. */
  matchesPlayed: number;
  /** The top of its Leaderboard, and the Player's own row if it's below that. */
  leaderboard: EventPlayer[];
}

/**
 * The last Event a New Player played in, in this Club, for Home (#95): the
 * Event of their latest Match that isn't Void, the same lookup Stats › Events
 * opens on (#94). None when they've played in no Event here.
 */
export async function getLastEvent(source: ScreenSource, playerId: string): Promise<LastEvent | null> {
  const tag = await lastEventPlayed(source, playerId);
  if (!tag) return null;

  const { leaderboard, matches } = await buildEventData(source, tag);
  const top = leaderboard.slice(0, LEADERBOARD_TOP);
  const mine = leaderboard.find((p) => p.id === playerId);
  return {
    name: tag,
    date: matches[0]?.matchDate ?? "",
    matchesPlayed: mine ? mine.wins + mine.losses : 0,
    leaderboard: mine && !top.includes(mine) ? [...top, mine] : top,
  };
}
