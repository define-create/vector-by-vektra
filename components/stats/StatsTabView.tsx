"use client";

import { useState } from "react";
import { TrajectorySection, type TrajectoryData } from "@/components/trajectory/TrajectorySection";
import MatchupsClient from "@/components/matchups/MatchupsClient";
import EventsTab from "@/components/stats/EventsTab";
import { type SlotPlayer } from "@/components/matchups/PlayerPairSelector";
import { NoMatchupYet } from "@/components/matchups/NoMatchupYet";
import { Segmented } from "@/components/Segmented";

type Tab = "stats" | "matchup" | "events";

const TABS = [
  { value: "stats", label: "Match Stats" },
  { value: "matchup", label: "Matchup" },
  { value: "events", label: "Events" },
] as const;

interface RecentPlayer {
  id: string;
  displayName: string;
  rating: number;
  claimed: boolean;
  matchCount: number;
}

interface StatsTabViewProps {
  myPlayerId: string | null;
  recentOpponents: RecentPlayer[];
  initialPartner: SlotPlayer | null;
  initialOpp1: SlotPlayer | null;
  initialOpp2: SlotPlayer | null;
  initialTab?: Extract<Tab, "stats" | "matchup">;
  /** Whether this Account can send Invites: a Guest can't (#66). */
  canInvite: boolean;
  eventTags: string[];
  /** The last Event the Player played in, for the Events tab (#94). */
  lastEvent: string | null;
  /** A new Player's labelled example numbers for Match Stats (#72). */
  preview?: TrajectoryData;
}

export default function StatsTabView({
  myPlayerId,
  recentOpponents,
  initialPartner,
  initialOpp1,
  initialOpp2,
  initialTab = "stats",
  canInvite,
  eventTags,
  lastEvent,
  preview,
}: StatsTabViewProps) {
  const [tab, setTab] = useState<Tab>(initialTab);

  return (
    <div className="flex h-full flex-col">
      <Segmented label="Stats" options={TABS} value={tab} onChange={setTab} className="mx-5 mt-1 shrink-0" panelClassName="flex-1 overflow-y-auto">
        {tab === "stats" && <TrajectorySection previewOverride={preview} />}
        {tab === "matchup" && (
          myPlayerId ? (
            <MatchupsClient
              myPlayerId={myPlayerId}
              recentOpponents={recentOpponents}
              initialPartner={initialPartner}
              initialOpp1={initialOpp1}
              initialOpp2={initialOpp2}
              canInvite={canInvite}
            />
          ) : (
            <NoMatchupYet on="tab" />
          )
        )}
        {tab === "events" && (
          <EventsTab initialTags={eventTags} lastEvent={lastEvent} hasPlayer={myPlayerId !== null} myPlayerId={myPlayerId} />
        )}
      </Segmented>
    </div>
  );
}
