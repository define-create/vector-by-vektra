/**
 * What the Event sheet and the Enter Match screen offer (spec #15, "Default
 * Event", "Event sheet" and "Recent Events").
 */

import type { PrismaClient } from "@/app/generated/prisma/client";
import { autoEventName } from "@/lib/auto-event-name";
import { nameKey } from "@/lib/name-key";
import { startOfClubDay } from "@/lib/time/club-day";

/** The open Club: its Events, its Matches and its days (#81). */
export interface EventClub {
  id: string;
  timeZone: string;
}

type Db = Pick<PrismaClient, "event" | "match" | "user">;

const WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const SEARCH_LIMIT = 10;

const windowStart = (now: Date) => new Date(now.getTime() - WINDOW_MS);

export interface EventSummary {
  name: string;
  /** Its Matches, not counting Void ones. */
  matches: number;
  matchesToday: number;
  lastMatchAt: Date | null;
  madeByYou: boolean;
  /** Who created it, or null if it has no Event row. */
  madeBy: string | null;
  /** The names on its Roster. */
  roster: string[];
}

/** Roster changes made by hand. Being recorded comes with a Match, which counts by itself. */
const byHandSince = (since: Date) => ({ source: "added" as const, addedAt: { gte: since } });

/**
 * The Event a Recorder starts with until they choose one, and the automatic
 * Event's name, which the Event sheet also offers. The Event is the one they
 * set up (created, or added Players to the Roster of) most recently this Club
 * Day that has no Match, not counting Void ones (as for Delete); otherwise the
 * automatic one, which gets an Event row only when it's first used.
 */
export async function defaultEvent(
  db: Db,
  userId: string,
  now: Date,
  club: EventClub,
): Promise<{ event: string; automatic: string } | null> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { displayName: true } });
  if (!user) return null;
  const automatic = await automaticEvent(db, user.displayName, now, club);
  return { event: (await setUpEvent(db, userId, now, club)) ?? automatic, automatic };
}

/** The Event this Account set up most recently this Club Day with no Match, if any. */
async function setUpEvent(db: Db, userId: string, now: Date, club: EventClub): Promise<string | null> {

  const today = startOfClubDay(now, club.timeZone);
  const added = { addedByUserId: userId, ...byHandSince(today) };
  const setUp = await db.event.findMany({
    where: {
      clubId: club.id,
      OR: [{ createdByUserId: userId, createdAt: { gte: today } }, { roster: { some: added } }],
    },
    select: {
      name: true,
      createdAt: true,
      roster: { where: added, orderBy: { addedAt: "desc" }, take: 1, select: { addedAt: true } },
    },
  });
  // A Roster change is always later than the Event's creation.
  const setUpAt = (e: (typeof setUp)[number]) => (e.roster[0]?.addedAt ?? e.createdAt).getTime();
  const names = setUp.sort((a, b) => setUpAt(b) - setUpAt(a)).map((e) => e.name);
  if (names.length > 0) {
    const used = await db.match.findMany({
      where: { clubId: club.id, tag: { in: names }, voidedAt: null },
      distinct: ["tag"],
      select: { tag: true },
    });
    const unused = names.find((name) => !used.some((m) => m.tag === name));
    if (unused) return unused;
  }
  return null;
}

/** How many numbered automatic names to try before giving up on a free one. */
const AUTOMATIC_TRIES = 20;

/**
 * The automatic Event's name for a Recorder: "MM/DD · <name>", or "MM/DD ·
 * <name> 2" and on when other Clubs already have it. Event names are still
 * unique across Clubs (ADR 0002), so recording in two Clubs on one Club Day
 * would otherwise clash. One this Club has is kept.
 */
async function automaticEvent(db: Db, recorder: string, now: Date, club: EventClub): Promise<string> {
  const base = autoEventName(now, recorder, club.timeZone);
  for (let n = 1; n <= AUTOMATIC_TRIES; n++) {
    const name = n === 1 ? base : `${base} ${n}`;
    const event = await db.event.findUnique({ where: { nameKey: nameKey(name) }, select: { clubId: true } });
    if (!event || event.clubId === club.id) return name;
  }
  return base;
}

/**
 * The last 7 days' Events, newest first: those anyone recorded a Match under or
 * added Players to the Roster of, and those this Account created, used or not.
 */
export async function recentEvents(db: Db, userId: string, now: Date, club: EventClub): Promise<EventSummary[]> {
  const since = windowStart(now);
  const [played, setUp] = await Promise.all([
    db.match.groupBy({
      by: ["tag"],
      where: { clubId: club.id, tag: { not: null }, voidedAt: null, matchDate: { gte: since } },
    }),
    db.event.findMany({
      where: {
        clubId: club.id,
        OR: [{ createdByUserId: userId, createdAt: { gte: since } }, { roster: { some: byHandSince(since) } }],
      },
      select: { name: true },
    }),
  ]);
  const names = new Set([...played.flatMap((r) => (r.tag ? [r.tag] : [])), ...setUp.map((e) => e.name)]);
  return summarise(db, [...names], userId, now, club);
}

/** The Club's Events whose name contains the text, ignoring case and spaces: the exact name first, then newest first. */
export async function searchEvents(
  db: Db,
  query: string,
  userId: string,
  now: Date,
  club: EventClub,
): Promise<EventSummary[]> {
  const key = nameKey(query);
  if (!key) return [];
  const rows = await db.event.findMany({ where: { clubId: club.id, nameKey: { contains: key } }, select: { name: true } });
  const found = await summarise(db, rows.map((r) => r.name), userId, now, club);
  const isExact = (e: EventSummary) => Number(nameKey(e.name) === key);
  return found.sort((a, b) => isExact(b) - isExact(a)).slice(0, SEARCH_LIMIT);
}

/**
 * Picks out the Club's Matches recorded this Club Day under an Event, or under
 * No Event (null), by anyone or by one Recorder. A Correction keeps its Match's
 * own date.
 */
export function todaysMatches(name: string | null, now: Date, club: EventClub, recorderUserId?: string) {
  return {
    clubId: club.id,
    tag: name,
    voidedAt: null,
    matchDate: { gte: startOfClubDay(now, club.timeZone) },
    ...(recorderUserId && { enteredByUserId: recorderUserId }),
  };
}

export function countMatchesToday(
  db: Pick<PrismaClient, "match">,
  name: string | null,
  now: Date,
  club: EventClub,
  recorderUserId?: string,
): Promise<number> {
  return db.match.count({ where: todaysMatches(name, now, club, recorderUserId) });
}

/** Newest first, by last Match or Roster change by hand, or by when it was created if it has neither. */
async function summarise(db: Db, names: string[], userId: string, now: Date, club: EventClub): Promise<EventSummary[]> {
  if (names.length === 0) return [];
  const live = { clubId: club.id, tag: { in: names }, voidedAt: null };
  const [all, today, events] = await Promise.all([
    db.match.groupBy({ by: ["tag"], where: live, _count: { id: true }, _max: { matchDate: true } }),
    db.match.groupBy({
      by: ["tag"],
      where: { ...live, matchDate: { gte: startOfClubDay(now, club.timeZone) } },
      _count: { id: true },
    }),
    db.event.findMany({
      where: { clubId: club.id, name: { in: names } },
      select: {
        name: true,
        createdByUserId: true,
        createdAt: true,
        createdBy: { select: { displayName: true } },
        roster: {
          where: { player: { deletedAt: null } },
          select: { source: true, addedAt: true, player: { select: { displayName: true } } },
        },
      },
    }),
  ]);
  return names
    .map((name) => {
      const total = all.find((r) => r.tag === name);
      const event = events.find((e) => e.name === name);
      const lastMatchAt = total?._max.matchDate ?? null;
      const summary: EventSummary = {
        name,
        matches: total?._count.id ?? 0,
        matchesToday: today.find((r) => r.tag === name)?._count.id ?? 0,
        lastMatchAt,
        madeByYou: event?.createdByUserId === userId,
        madeBy: event?.createdBy.displayName ?? null,
        roster: (event?.roster ?? []).map((r) => r.player.displayName).sort((a, b) => a.localeCompare(b)),
      };
      const changes = (event?.roster ?? []).filter((r) => r.source === "added").map((r) => r.addedAt.getTime());
      const at = Math.max(lastMatchAt?.getTime() ?? 0, ...changes) || (event?.createdAt?.getTime() ?? 0);
      return { summary, at };
    })
    .sort((a, b) => b.at - a.at || a.summary.name.localeCompare(b.summary.name))
    .map((e) => e.summary);
}
