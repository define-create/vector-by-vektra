import Link from "next/link";
import { Podium } from "@/components/events/Podium";
import { LeaderboardTable } from "@/components/events/LeaderboardTable";
import { EventMatchList } from "@/components/events/EventMatchList";
import type { DemoLeaderboardsData } from "@/lib/demo/screens";
import { DemoFrame } from "./DemoFrame";

/** The demo's Leaderboards (#74): each Event's Podium, Leaderboard and Matches. */
export function DemoLeaderboards({ clubName, events, selected, eventData }: DemoLeaderboardsData) {
  return (
    <DemoFrame clubName={clubName} active="leaderboards">
      <div className="flex flex-col gap-8 p-5 pb-8">
        <nav aria-label="Events" className="flex flex-wrap gap-2">
          {events.map((e) => (
            <Link
              key={e}
              href={`/demo/leaderboards?event=${encodeURIComponent(e)}`}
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
    </DemoFrame>
  );
}
