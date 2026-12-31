/**
 * Club-local day boundaries.
 *
 * The club plays in New York, but servers (Vercel) run in UTC. An evening game
 * at 9 pm New York time is already the next day in UTC, so "today" must be
 * worked out in the club's time zone — never with `new Date().setHours(0)`.
 * The project has no date library; this uses `Intl` and handles daylight saving.
 */

export const CLUB_TIME_ZONE = "America/New_York";

const clocks = new Map<string, Intl.DateTimeFormat>();

/** A wall clock for a time zone, made once per zone. */
function clockFor(timeZone: string): Intl.DateTimeFormat {
  let clock = clocks.get(timeZone);
  if (!clock) {
    clock = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    clocks.set(timeZone, clock);
  }
  return clock;
}

/** The wall-clock reading at `instant` in a Club's time zone. */
function wallClock(instant: Date, timeZone = CLUB_TIME_ZONE) {
  const parts = clockFor(timeZone).formatToParts(instant);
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
function clubOffsetMs(instant: Date, timeZone = CLUB_TIME_ZONE): number {
  const w = wallClock(instant, timeZone);
  const wallAsUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
  return wallAsUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/**
 * The UTC instant of the most recent midnight in the club's time zone: the
 * Founders Club's unless another Club's `timeZone` (IANA) is given.
 */
export function startOfClubDay(now: Date, timeZone = CLUB_TIME_ZONE): Date {
  const { year, month, day } = wallClock(now, timeZone);
  const midnightAsUtc = Date.UTC(year, month - 1, day);
  // First guess uses the offset at UTC midnight; the second pass re-reads the
  // offset at that guess, so a day on which the clocks change still lands on
  // the club's real midnight.
  const guess = midnightAsUtc - clubOffsetMs(new Date(midnightAsUtc), timeZone);
  return new Date(midnightAsUtc - clubOffsetMs(new Date(guess), timeZone));
}

/**
 * The UTC instant of the club midnight that ends `instant`'s Club Day.
 * A Club Day is 23 or 25 hours long when the clocks change, so this reads the
 * next day's midnight rather than adding 24 hours.
 */
export function startOfNextClubDay(instant: Date, timeZone = CLUB_TIME_ZONE): Date {
  const start = startOfClubDay(instant, timeZone);
  // 36 hours after midnight always falls on the next Club Day (days are 23–25 h).
  return startOfClubDay(new Date(start.getTime() + 36 * 60 * 60 * 1000), timeZone);
}

/**
 * The club midnight that starts the Club Day `days` days before `now`'s.
 * Lands at midday before rounding down, so clock changes can't shift the day.
 */
export function startOfClubDayBefore(now: Date, days: number): Date {
  return startOfClubDay(new Date(startOfClubDay(now).getTime() + (12 - days * 24) * 60 * 60 * 1000));
}

/**
 * The club's calendar date at `instant`, as YYYY-MM-DD (e.g. a 9 pm game keeps
 * its New York date): the Founders Club's unless another `timeZone` is given.
 */
export function clubDayKey(instant: Date, timeZone = CLUB_TIME_ZONE): string {
  const { year, month, day } = wallClock(instant, timeZone);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

const clubDate = new Intl.DateTimeFormat("en-US", {
  timeZone: CLUB_TIME_ZONE,
  weekday: "short",
  month: "short",
  day: "numeric",
});

/** "today", "yesterday", or the Club Day as "Sat, Dec 12". */
export function clubDayLabel(instant: Date, now: Date): string {
  const day = clubDayKey(instant);
  if (day === clubDayKey(now)) return "today";
  if (day === clubDayKey(new Date(startOfClubDay(now).getTime() - 1))) return "yesterday";
  return clubDate.format(instant);
}

const shortDate = new Intl.DateTimeFormat("en-US", { timeZone: CLUB_TIME_ZONE, month: "short", day: "numeric" });

/** The club's date at `instant`, as "Dec 12". */
export function clubShortDate(instant: Date): string {
  return shortDate.format(instant);
}

const clubYear = new Intl.DateTimeFormat("en-US", { timeZone: CLUB_TIME_ZONE, year: "numeric" });

/** The club's date at `instant`, as "Dec 12", or "Dec 12, 2025" when that isn't this year. */
export function clubDateLabel(instant: Date, now: Date): string {
  const year = clubYear.format(instant);
  return year === clubYear.format(now) ? shortDate.format(instant) : `${shortDate.format(instant)}, ${year}`;
}

const clubMonth = new Intl.DateTimeFormat("en-US", { timeZone: CLUB_TIME_ZONE, month: "long", year: "numeric" });

/** The club's month at `instant`, as "December 2026". */
export function clubMonthLabel(instant: Date): string {
  return clubMonth.format(instant);
}

/** A clock for each time zone asked for, made once. */
const clubTimes = new Map<string, Intl.DateTimeFormat>();

/** The club's time at `instant`, as "2:37 PM": the Founders Club's unless another `timeZone` is given. */
export function clubTimeLabel(instant: Date, timeZone = CLUB_TIME_ZONE): string {
  let format = clubTimes.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" });
    clubTimes.set(timeZone, format);
  }
  // Newer ICU puts a narrow no-break space before AM/PM.
  return format.format(instant).replace(/\u202f/g, " ");
}

/** "today at 2:37 PM", "yesterday at 2:37 PM" or "on Sat, Dec 12 at 2:37 PM". */
export function clubMomentLabel(instant: Date, now: Date): string {
  const day = clubDayLabel(instant, now);
  return `${day === "today" || day === "yesterday" ? "" : "on "}${day} at ${clubTimeLabel(instant)}`;
}

/** This phone's time zone, sent with a Match that may start a Club (#83). Runs in the browser. */
export function deviceTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
}
