// What the demo's screens show (#74, #75), read from the invented Club through the
// same services the real screens use. Nothing here reads the database.

import { createDemoSource, demoData, DEMO_VIEWER } from "@/lib/screen-data/demo";
import { DEMO_CLUB_ID } from "@/lib/demo/generate";
import { buildCommandData, type CommandData } from "@/lib/services/command";
import { getClubHome, type ClubHome } from "@/lib/services/club-home";
import { buildEventData, type EventData } from "@/lib/services/events";
import { eventTags } from "@/lib/services/pickers";
import { buildProjection, type ProjectionData } from "@/lib/services/projection";
import { buildTrajectory, type Horizon } from "@/lib/services/trajectory";
import type { TrajectoryData } from "@/components/trajectory/TrajectorySection";

export interface DemoHomeData {
  clubName: string;
  viewerName: string;
  data: CommandData;
  home: ClubHome;
}

export interface DemoLeaderboardsData {
  clubName: string;
  events: string[];
  selected: string | null;
  eventData: EventData | null;
}

export async function loadDemoHome(now: Date = new Date()): Promise<DemoHomeData> {
  const source = createDemoSource(demoData(), now);
  const [data, home, clubName] = await Promise.all([
    buildCommandData(source, DEMO_VIEWER),
    getClubHome(DEMO_CLUB_ID, source),
    source.clubName(DEMO_CLUB_ID),
  ]);
  return { clubName: clubName ?? "", viewerName: data.myPlayerDisplayName ?? "", data, home };
}

/** The Events, latest first, and the one asked for (the latest when it isn't one of them). */
export async function loadDemoLeaderboards(now: Date = new Date(), event?: string): Promise<DemoLeaderboardsData> {
  const source = createDemoSource(demoData(), now);
  // Every Event in the Club, as an Admin sees them.
  const events = await eventTags(source, { isAdmin: true, playerId: null });
  const selected = event && events.includes(event) ? event : events[0] ?? null;
  return {
    clubName: (await source.clubName(DEMO_CLUB_ID)) ?? "",
    events,
    selected,
    eventData: selected ? await buildEventData(source, selected) : null,
  };
}

export interface DemoStatsData {
  clubName: string;
  viewerName: string;
  /** Every time range, worked out here, so changing it asks nothing of the API. */
  byHorizon: Record<Horizon, TrajectoryData>;
}

export async function loadDemoStats(now: Date = new Date()): Promise<DemoStatsData> {
  const source = createDemoSource(demoData(), now);
  const [tenGames, week, month, clubName, viewer] = await Promise.all([
    buildTrajectory(source, DEMO_VIEWER, "10games", now),
    buildTrajectory(source, DEMO_VIEWER, "7days", now),
    buildTrajectory(source, DEMO_VIEWER, "30days", now),
    source.clubName(DEMO_CLUB_ID),
    source.playerOfAccount(DEMO_VIEWER),
  ]);
  return {
    clubName: clubName ?? "",
    viewerName: viewer?.displayName ?? "",
    byHorizon: { "10games": tenGames, "7days": week, "30days": month },
  };
}

/** The demo Player's partner and opponents, by Player id. */
export interface DemoLineup {
  partner: string;
  opp1: string;
  opp2: string;
}

export interface DemoMatchupData {
  clubName: string;
  viewer: { id: string; name: string };
  /** Everyone the demo Player can be paired with or against, by name. */
  players: { id: string; name: string }[];
  lineup: DemoLineup;
  projection: ProjectionData | null;
}

/** The demo Player's latest Match: their partner, then the other side. */
function latestLineup(): DemoLineup {
  const data = demoData();
  const v = data.viewerId;
  const latest = [...data.matches]
    .filter((m) => m.team1.includes(v) || m.team2.includes(v))
    .sort((a, b) => Date.parse(b.matchDate) - Date.parse(a.matchDate) || Date.parse(b.createdAt) - Date.parse(a.createdAt))[0]!;
  const [mine, theirs] = latest.team1.includes(v) ? [latest.team1, latest.team2] : [latest.team2, latest.team1];
  return { partner: mine.find((id) => id !== v)!, opp1: theirs[0]!, opp2: theirs[1]! };
}

/**
 * A Matchup Projection for the demo Player and the three Players asked for, or
 * their latest Match's lineup when those aren't three other demo Players.
 */
export async function loadDemoMatchup(now: Date = new Date(), asked?: Partial<DemoLineup>): Promise<DemoMatchupData> {
  const data = demoData();
  const source = createDemoSource(data, now);
  const others = data.players.filter((p) => p.id !== data.viewerId);
  const ids = [asked?.partner, asked?.opp1, asked?.opp2];
  const valid = ids.every((id) => others.some((p) => p.id === id)) && new Set(ids).size === 3;
  const lineup = valid ? (asked as DemoLineup) : latestLineup();
  const viewer = data.players.find((p) => p.id === data.viewerId)!;
  const result = await buildProjection(source, DEMO_VIEWER, [viewer.id, lineup.partner, lineup.opp1, lineup.opp2]);
  return {
    clubName: (await source.clubName(DEMO_CLUB_ID)) ?? "",
    viewer: { id: viewer.id, name: viewer.displayName },
    players: others.map((p) => ({ id: p.id, name: p.displayName })).sort((a, b) => a.name.localeCompare(b.name)),
    lineup: { partner: lineup.partner, opp1: lineup.opp1, opp2: lineup.opp2 },
    projection: result.ok ? result.data : null,
  };
}
