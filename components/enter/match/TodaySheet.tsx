"use client";

import { useState } from "react";
import Link from "next/link";
import Sheet from "@/components/enter/match/Sheet";
import { ChevronRightIcon } from "@/components/VectorIcons";
import { textLink } from "@/components/enter/match/ui";
import { clubTimeLabel } from "@/lib/time/club-day";
import type { TodaysMatch } from "@/lib/services/todays-matches";

/** A row of the sheet: at least 60px, 14px corners, the edge. */
const rowLook = "flex min-h-[60px] items-center gap-2.5 rounded-[14px] border-2 border-(--em-edge)";

/** A Match recorded less than this long ago was saved "Just now". */
const JUST_NOW_MS = 60_000;

/** When a Match was saved: "Just now", or the Club's time, as "10:42 AM". */
export function savedWhen(recordedAt: string, now: Date, timeZone?: string): string {
  const at = new Date(recordedAt);
  return now.getTime() - at.getTime() < JUST_NOW_MS ? "Just now" : clubTimeLabel(at, timeZone);
}

/**
 * The Today sheet (#146), from the top line's Today's Matches: a row for each Match you recorded
 * today under the Event, newest first, each opening the Match's page. The newest ends in Undo (#149),
 * which takes it back: `onUndo` answers null once it's undone, or why it couldn't be.
 */
export default function TodaySheet({
  event,
  matches,
  timeZone,
  onUndo,
  onClose,
}: {
  /** The Event in the top line, or null for No Event. */
  event: string | null;
  /** Null while they're loading. */
  matches: TodaysMatch[] | null;
  /** The open Club's, for the times. */
  timeZone?: string;
  onUndo: (matchId: string) => Promise<string | null>;
  onClose: () => void;
}) {
  const now = new Date();
  const [undoing, setUndoing] = useState(false);
  const [undoError, setUndoError] = useState<string | null>(null);

  async function undo(matchId: string) {
    setUndoing(true);
    setUndoError(null);
    const error = await onUndo(matchId);
    setUndoing(false);
    setUndoError(error);
  }

  const words = (m: TodaysMatch) => (
    <span className="min-w-0 flex-1">
      <span className="block text-[17px] font-bold">{m.result}</span>
      <span className="mt-0.5 block text-[14px] text-(--em-sub)">{savedWhen(m.recordedAt, now, timeZone)}</span>
    </span>
  );
  return (
    <Sheet title="Today" onClose={onClose}>
      {matches === null ? null : matches.length === 0 ? (
        <p className="text-[15px] text-(--em-sub)">No Matches yet today.</p>
      ) : (
        <>
          {matches.map((m, i) =>
            i === 0 ? (
              <div key={m.id} className={`${rowLook} pr-2`}>
                <Link href={`/match/${m.id}`} className="flex min-w-0 flex-1 self-stretch items-center py-2 pl-3.5">
                  {words(m)}
                </Link>
                <button
                  type="button"
                  aria-label={`Undo ${m.result}`}
                  disabled={undoing}
                  onClick={() => undo(m.id)}
                  className={`${textLink} flex-none px-1.5 py-3 text-[16px] disabled:opacity-60`}
                >
                  Undo
                </button>
              </div>
            ) : (
              <Link key={m.id} href={`/match/${m.id}`} className={`${rowLook} px-3.5 py-2`}>
                {words(m)}
                <ChevronRightIcon className="flex-none text-(--em-sub)" />
              </Link>
            ),
          )}
          {undoError !== null && (
            <p role="alert" className="rounded-xl border-2 border-(--em-lost) px-3 py-2.5 text-[15px] font-semibold">
              {undoError}
            </p>
          )}
          <p className="mt-0.5 text-[15px] text-(--em-sub)">
            {event ?? "No Event"} · {matches.length} today. Open one to see it, Edit it or Dispute it.
          </p>
        </>
      )}
    </Sheet>
  );
}
