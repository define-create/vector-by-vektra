"use client";

import { useEffect, useState } from "react";
import { TagSelector } from "@/components/events/TagSelector";
import { Podium } from "@/components/events/Podium";
import { SharePodium } from "@/components/events/SharePodium";
import { LeaderboardTable } from "@/components/events/LeaderboardTable";
import { EventMatchList } from "@/components/events/EventMatchList";
import { type EventData } from "@/lib/services/events";
import { GetYourHistoryLink } from "@/components/new-player/links";
import { MetricInfoSheet } from "@/components/command/MetricInfoSheet";
import { TERM_INFO } from "@/lib/explanations";

interface EventsTabProps {
  initialTags: string[];
  /** The last Event the Player played in: the tab opens on it (#94). */
  lastEvent: string | null;
  /** An Account with no Player gets Home's get-your-history link here (#104). */
  hasPlayer: boolean;
  /** The Account's Player: one who played in the Event can share its Podium (#106). */
  myPlayerId?: string | null;
}

export default function EventsTab({ initialTags, lastEvent, hasPlayer, myPlayerId = null }: EventsTabProps) {
  const [selectedTag, setSelectedTag] = useState<string | null>(lastEvent);
  const [data, setData] = useState<EventData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadTag(tag: string) {
    if (!tag) {
      setSelectedTag(null);
      setData(null);
      return;
    }
    setSelectedTag(tag);
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/events?tag=${encodeURIComponent(tag)}`);
      if (!res.ok) {
        const body = (await res.json()) as { error?: string };
        setError(body.error ?? "Failed to load event data");
        setData(null);
      } else {
        const json = (await res.json()) as EventData;
        setData(json);
      }
    } catch {
      setError("Network error — please try again");
      setData(null);
    } finally {
      setLoading(false);
    }
  }

  // Open on the last Event played (#94); the picker changes it from there.
  useEffect(() => {
    if (lastEvent) void loadTag(lastEvent);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on opening
  }, []);

  return (
    <div className="flex flex-col gap-8 p-5 pb-24">
      {/* Tag selector — uses server-provided tags, no fetch */}
      <div>
        <div className="mb-2 flex items-center gap-1.5">
          <span className="text-xs font-medium uppercase tracking-widest text-zinc-500">Event</span>
          <MetricInfoSheet metric={TERM_INFO.event} />
        </div>
        <TagSelector value={selectedTag} onChange={loadTag} tags={initialTags} hideLabel />
        {lastEvent && selectedTag === lastEvent && (
          <p className="mt-2 text-sm text-zinc-400">Your last Event</p>
        )}
      </div>

      {/* Empty state */}
      {!selectedTag && (hasPlayer || initialTags.length > 0) && (
        <p className="text-sm text-zinc-500 italic">
          Select an event to view results.
        </p>
      )}

      {/* An Account with no Player: claim the Player they already are (#104) */}
      {!selectedTag && !hasPlayer && <GetYourHistoryLink />}

      {/* Loading */}
      {selectedTag && loading && (
        <p className="text-sm text-zinc-400">Loading…</p>
      )}

      {/* Error */}
      {error && (
        <p className="text-sm text-rose-400">{error}</p>
      )}

      {/* Event content */}
      {data && !loading && (
        <div className="flex flex-col gap-8">
          {data.matches.length > 0 && (
            <Podium
              players={data.leaderboard}
              action={
                selectedTag && myPlayerId && data.leaderboard.some((p) => p.id === myPlayerId) ? (
                  <SharePodium key={selectedTag} tag={selectedTag} />
                ) : undefined
              }
            />
          )}
          <LeaderboardTable players={data.leaderboard} />
          <EventMatchList matches={data.matches} />
        </div>
      )}
    </div>
  );
}
