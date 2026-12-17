/**
 * The sentence the Enter Match screen shows for a probable duplicate: who
 * recorded the earlier Match, when (in club time), and under which Event.
 */

import { CLUB_TIME_ZONE, clubDayKey, startOfClubDay } from "@/lib/time/club-day";

export interface EarlierMatchSummary {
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
const clubDate = new Intl.DateTimeFormat("en-US", {
  timeZone: CLUB_TIME_ZONE,
  weekday: "short",
  month: "short",
  day: "numeric",
});

// Newer ICU puts a narrow no-break space before AM/PM.
const plain = (s: string) => s.replace(/\u202f/g, " ");

function whenRecorded(matchDate: Date, now: Date): string {
  const time = plain(clubTime.format(matchDate));
  const day = clubDayKey(matchDate);
  if (day === clubDayKey(now)) return `today at ${time}`;
  const yesterday = new Date(startOfClubDay(now).getTime() - 1);
  if (day === clubDayKey(yesterday)) return `yesterday at ${time}`;
  return `on ${plain(clubDate.format(matchDate))} at ${time}`;
}

export function duplicateWarningText(earlier: EarlierMatchSummary, now: Date = new Date()): string {
  const who = earlier.recordedByYou ? "You" : earlier.recordedBy;
  const event = earlier.event ? `, under ${earlier.event}` : "";
  return `${who} already recorded this Match ${whenRecorded(new Date(earlier.matchDate), now)}${event}.`;
}
