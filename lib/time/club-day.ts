/**
 * Club-local day boundaries.
 *
 * The club plays in New York, but servers (Vercel) run in UTC. An evening game
 * at 9 pm New York time is already the next day in UTC, so "today" must be
 * worked out in the club's time zone — never with `new Date().setHours(0)`.
 * The project has no date library; this uses `Intl` and handles daylight saving.
 */

export const CLUB_TIME_ZONE = "America/New_York";

const clubClock = new Intl.DateTimeFormat("en-US", {
  timeZone: CLUB_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

/** The club's wall-clock reading at `instant`. */
function wallClock(instant: Date) {
  const parts = clubClock.formatToParts(instant);
  const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)!.value);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
    second: get("second"),
  };
}

/** The club's offset from UTC at `instant`, in ms (e.g. −4 h during daylight saving). */
function clubOffsetMs(instant: Date): number {
  const w = wallClock(instant);
  const wallAsUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
  return wallAsUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/** The UTC instant of the most recent midnight in the club's time zone. */
export function startOfClubDay(now: Date): Date {
  const { year, month, day } = wallClock(now);
  const midnightAsUtc = Date.UTC(year, month - 1, day);
  // First guess uses the offset at UTC midnight; the second pass re-reads the
  // offset at that guess, so a day on which the clocks change still lands on
  // the club's real midnight.
  const guess = midnightAsUtc - clubOffsetMs(new Date(midnightAsUtc));
  return new Date(midnightAsUtc - clubOffsetMs(new Date(guess)));
}
