// What the demo's screens show (#74), read from the invented Club through the
// same services the real screens use. Nothing here reads the database.

import { createDemoSource, demoData, DEMO_VIEWER } from "@/lib/screen-data/demo";
import { DEMO_CLUB_ID } from "@/lib/demo/generate";
import { buildCommandData, type CommandData } from "@/lib/services/command";
import { getClubHome, type ClubHome } from "@/lib/services/club-home";
import { buildEventData, type EventData } from "@/lib/services/events";
import { eventTags } from "@/lib/services/pickers";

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
