/**
 * What the Event sheet and the Enter Match screen offer (spec #15, "Default
 * Event", "Event sheet" and "Recent Events").
 */

import type { PrismaClient } from "@/app/generated/prisma/client";
import { autoEventName } from "@/lib/auto-event-name";
import { nameKey } from "@/lib/name-key";
import { startOfClubDay } from "@/lib/time/club-day";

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
}

/**
 * The Event a Recorder starts a new Club Day with: the one they set up most
 * recently, in the last 7 days, that has never had a Match; otherwise the
 * auto-named one, which gets an Event row only when it's first used.
 */
export async function defaultEvent(db: Db, userId: string, now: Date): Promise<string | null> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { displayName: true } });
  if (!user) return null;

  const created = await db.event.findMany({
    where: { createdByUserId: userId, createdAt: { gte: windowStart(now) } },
    orderBy: { createdAt: "desc" },
    select: { name: true, createdAt: true },
  });
  // An auto-named Event whose only Match was moved away was never set up, and
  // carries an old date.
  const names = created
    .filter((e) => e.name !== autoEventName(e.createdAt, user.displayName))
    .map((e) => e.name);
  if (names.length > 0) {
    const used = await db.match.findMany({
      where: { tag: { in: names } }, // Void ones too: the Event has been played
      distinct: ["tag"],
      select: { tag: true },
    });
    const unused = names.find((name) => !used.some((m) => m.tag === name));
    if (unused) return unused;
  }
  return autoEventName(now, user.displayName);
}

/** Events with a Match recorded by anyone in the last 7 days, newest first. */
export async function recentEvents(db: Db, userId: string, now: Date): Promise<EventSummary[]> {
  const rows = await db.match.groupBy({
    by: ["tag"],
    where: { tag: { not: null }, voidedAt: null, matchDate: { gte: windowStart(now) } },
  });
  return summarise(db, rows.flatMap((r) => (r.tag ? [r.tag] : [])), userId, now);
}

/** Every Event whose name contains the text, ignoring case and spaces: the exact name first, then newest first. */
export async function searchEvents(db: Db, query: string, userId: string, now: Date): Promise<EventSummary[]> {
  const key = nameKey(query);
  if (!key) return [];
  const rows = await db.event.findMany({ where: { nameKey: { contains: key } }, select: { name: true } });
  const found = await summarise(db, rows.map((r) => r.name), userId, now);
  const isExact = (e: EventSummary) => Number(nameKey(e.name) === key);
  return found.sort((a, b) => isExact(b) - isExact(a)).slice(0, SEARCH_LIMIT);
}

/** The Event's Matches recorded this Club Day by anyone. A Correction keeps its Match's own date. */
export function countMatchesToday(db: Pick<PrismaClient, "match">, name: string, now: Date): Promise<number> {
  return db.match.count({ where: { tag: name, voidedAt: null, matchDate: { gte: startOfClubDay(now) } } });
}

/** Newest Match first, Events with no Match last. */
async function summarise(db: Db, names: string[], userId: string, now: Date): Promise<EventSummary[]> {
  if (names.length === 0) return [];
  const live = { tag: { in: names }, voidedAt: null };
  const [all, today, events] = await Promise.all([
    db.match.groupBy({ by: ["tag"], where: live, _count: { id: true }, _max: { matchDate: true } }),
    db.match.groupBy({
      by: ["tag"],
      where: { ...live, matchDate: { gte: startOfClubDay(now) } },
      _count: { id: true },
    }),
    db.event.findMany({
      where: { name: { in: names } },
      select: { name: true, createdByUserId: true, createdBy: { select: { displayName: true } } },
    }),
  ]);
  return names
    .map((name) => {
      const total = all.find((r) => r.tag === name);
      const event = events.find((e) => e.name === name);
      return {
        name,
        matches: total?._count.id ?? 0,
        matchesToday: today.find((r) => r.tag === name)?._count.id ?? 0,
        lastMatchAt: total?._max.matchDate ?? null,
        madeByYou: event?.createdByUserId === userId,
        madeBy: event?.createdBy.displayName ?? null,
      };
    })
    .sort((a, b) => (b.lastMatchAt?.getTime() ?? 0) - (a.lastMatchAt?.getTime() ?? 0) || a.name.localeCompare(b.name));
}
