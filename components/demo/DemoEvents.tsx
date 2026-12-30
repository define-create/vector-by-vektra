import Link from "next/link";
import { Podium } from "@/components/events/Podium";
import { LeaderboardTable } from "@/components/events/LeaderboardTable";
import { EventMatchList } from "@/components/events/EventMatchList";
import type { DemoEventsData } from "@/lib/demo/screens";
import { DemoFrame } from "./DemoFrame";
import { DemoStatsTabs } from "./DemoStatsTabs";

/** The Demo's Events (#74, #132): each Event's Podium, Leaderboard and Matches, under the Stats tabs. */
export function DemoEvents({ clubName, events, selected, eventData }: DemoEventsData) {
  return (
    <DemoFrame clubName={clubName} tab="stats">
      <DemoStatsTabs open="events">
        <div className="flex flex-col gap-8 p-5 pb-8">
          <nav aria-label="Events" className="flex flex-wrap gap-2">
            {events.map((e) => (
              <Link
                key={e}
                href={`/demo/events?event=${encodeURIComponent(e)}`}
                aria-current={e === selected ? "page" : undefined}
                className={`rounded-full px-3 py-1.5 text-sm ${
                  e === selected ? "bg-zinc-100 text-zinc-900 font-medium" : "bg-zinc-800 text-zinc-300"
                }`}
              >
                {e}
              </Link>
            ))}
          </nav>

          {eventData && (
            <div className="flex flex-col gap-8">
              {eventData.matches.length > 0 && <Podium players={eventData.leaderboard} />}
              <LeaderboardTable players={eventData.leaderboard} />
              <EventMatchList matches={eventData.matches} />
            </div>
          )}
        </div>
      </DemoStatsTabs>
    </DemoFrame>
  );
}
