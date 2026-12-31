"use client";

import Link from "next/link";
import Sheet from "@/components/enter/match/Sheet";
import { ChevronRightIcon } from "@/components/VectorIcons";
import { clubTimeLabel } from "@/lib/time/club-day";
import type { TodaysMatch } from "@/lib/services/todays-matches";

/** A Match recorded less than this long ago was saved "Just now". */
const JUST_NOW_MS = 60_000;

/** When a Match was saved: "Just now", or the Club's time, as "10:42 AM". */
export function savedWhen(recordedAt: string, now: Date, timeZone?: string): string {
  const at = new Date(recordedAt);
  return now.getTime() - at.getTime() < JUST_NOW_MS ? "Just now" : clubTimeLabel(at, timeZone);
}

/**
 * The Today sheet (#146), from the top line's Today's Matches: a row for each Match you recorded
 * today under the Event, newest first, each opening the Match's page.
 */
export default function TodaySheet({
  event,
  matches,
  timeZone,
  onClose,
}: {
  /** The Event in the top line, or null for No Event. */
  event: string | null;
  /** Null while they're loading. */
  matches: TodaysMatch[] | null;
  /** The open Club's, for the times. */
  timeZone?: string;
  onClose: () => void;
}) {
  const now = new Date();
  return (
    <Sheet title="Today" onClose={onClose}>
      {matches === null ? null : matches.length === 0 ? (
        <p className="text-[15px] text-(--em-sub)">No Matches yet today.</p>
      ) : (
        <>
          {matches.map((m) => (
            <Link
              key={m.id}
              href={`/match/${m.id}`}
              className="flex min-h-[60px] items-center gap-2.5 rounded-[14px] border-2 border-(--em-edge) px-3.5 py-2"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[17px] font-bold">{m.result}</span>
                <span className="mt-0.5 block text-[14px] text-(--em-sub)">{savedWhen(m.recordedAt, now, timeZone)}</span>
              </span>
              <ChevronRightIcon className="flex-none text-(--em-sub)" />
            </Link>
          ))}
          <p className="mt-0.5 text-[15px] text-(--em-sub)">
            {event ?? "No Event"} · {matches.length} today. Open one to see it, Edit it or Dispute it.
          </p>
        </>
      )}
    </Sheet>
  );
}
