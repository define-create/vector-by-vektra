/**
 * The sentence the Enter Match screen shows for a probable duplicate: who
 * recorded the earlier Match, when (in club time), and under which Event.
 */

import { CLUB_TIME_ZONE, clubDayLabel } from "@/lib/time/club-day";

export interface EarlierMatchSummary {
  id: string;
  matchDate: string;
  event: string | null;
  recordedBy: string;
  recordedByYou: boolean;
}

const clubTime = new Intl.DateTimeFormat("en-US", {
  timeZone: CLUB_TIME_ZONE,
  hour: "numeric",
  minute: "2-digit",
});

// Newer ICU puts a narrow no-break space before AM/PM.
const plain = (s: string) => s.replace(/\u202f/g, " ");

function whenRecorded(matchDate: Date, now: Date): string {
  const time = plain(clubTime.format(matchDate));
  const day = clubDayLabel(matchDate, now);
  return `${day === "today" || day === "yesterday" ? "" : "on "}${day} at ${time}`;
}

export function duplicateWarningText(earlier: EarlierMatchSummary, now: Date = new Date()): string {
  const who = earlier.recordedByYou ? "You" : earlier.recordedBy;
  const event = earlier.event ? `, under ${earlier.event}` : "";
  return `${who} already recorded this Match ${whenRecorded(new Date(earlier.matchDate), now)}${event}.`;
}
