/**
 * The Event rows behind Tags (spec #15, "Domain and schema"). Matches link to
 * their Event by its name, in Match.tag, so a Match must always be saved with
 * the Event's own spelling: these functions return it.
 */

import type { Prisma } from "@/app/generated/prisma/client";
import { nameKey, normaliseName } from "@/lib/name-key";
import { todaysMatches } from "@/lib/services/event-choice";
import { addToRoster, moveRosterEntries } from "@/lib/services/roster";

type EventDb = Pick<Prisma.TransactionClient, "event">;

/** The existing Event's name for a typed Tag, ignoring case and spaces, or the Tag tidied up. */
export async function findEventName(db: EventDb, typed: string): Promise<string> {
  const event = await db.event.findUnique({ where: { nameKey: nameKey(typed) }, select: { name: true } });
  return event?.name ?? normaliseName(typed);
}

/** Like findEventName, and creates the Event on first use. Run it in the transaction that saves the Tag. */
export async function ensureEvent(tx: EventDb, typed: string, userId: string): Promise<string> {
  const name = normaliseName(typed);
  const key = nameKey(typed);
  const existing = await tx.event.findUnique({ where: { nameKey: key }, select: { name: true } });
  if (existing) return existing.name;

  // Two Recorders can use a new Event at the same moment: the second insert is
  // skipped, and the first one's spelling is read back.
  await tx.event.createMany({ data: [{ name, nameKey: key, createdByUserId: userId }], skipDuplicates: true });
  return findEventName(tx, name);
}

/**
 * Renames an Event and the Tag on its Matches. Renaming onto another existing
 * Event merges the two, Rosters included, under that Event's name.
 */
export async function renameEvent(
  tx: Pick<Prisma.TransactionClient, "event" | "match" | "rosterEntry">,
  from: string,
  to: string,
): Promise<{ name: string; matchesUpdated: number; merged: boolean }> {
  const toKey = nameKey(to);
  const source = await tx.event.findUnique({ where: { nameKey: nameKey(from) } });
  // The same key on both sides only changes the spelling.
  const target = toKey === nameKey(from) ? null : await tx.event.findUnique({ where: { nameKey: toKey } });
  const name = target?.name ?? normaliseName(to);

  // A Tag saved before Events were records can lack a row: its first Match says who started it.
  const firstMatch =
    source || target
      ? null
      : await tx.match.findFirst({
          where: { tag: from, voidedAt: null },
          orderBy: { createdAt: "asc" },
          select: { enteredByUserId: true, createdAt: true },
        });

  const { count } = await tx.match.updateMany({
    where: { tag: { in: [...new Set([from, source?.name ?? from])] }, voidedAt: null },
    data: { tag: name },
  });

  if (target) {
    if (source) {
      await moveRosterEntries(tx, "eventId", source.id, target.id);
      await tx.event.delete({ where: { id: source.id } });
    }
  } else if (source) {
    await tx.event.update({ where: { id: source.id }, data: { name, nameKey: toKey } });
  } else if (firstMatch) {
    await tx.event.create({
      data: { name, nameKey: toKey, createdByUserId: firstMatch.enteredByUserId, createdAt: firstMatch.createdAt },
    });
  }
  return { name, matchesUpdated: count, merged: target !== null };
}

/**
 * Moves the Matches this Account recorded this Club Day from one Event to
 * another. Either can be No Event (null). Only their Tag changes: it isn't part of the result,
 * so nothing is Voided. Their Players join the new Event's Roster.
 */
export async function moveTodaysMatches(
  tx: Pick<Prisma.TransactionClient, "event" | "match" | "rosterEntry">,
  from: string | null,
  to: string | null,
  userId: string,
  now: Date,
): Promise<{ event: string | null; moved: number }> {
  const matches = await tx.match.findMany({
    where: todaysMatches(from && (await findEventName(tx, from)), now, userId),
    select: { id: true, participants: { select: { playerId: true } } },
  });
  if (matches.length === 0) return { event: to && (await findEventName(tx, to)), moved: 0 };

  const event = to && (await ensureEvent(tx, to, userId));
  const { count } = await tx.match.updateMany({
    where: { id: { in: matches.map((m) => m.id) }, voidedAt: null },
    data: { tag: event },
  });
  if (event) {
    const played = matches.flatMap((m) => m.participants.map((p) => p.playerId));
    await addToRoster(tx, event, played, userId, "recorded");
  }
  return { event, moved: count };
}

/**
 * Deletes an Event made by mistake: only by the Account that created it, and
 * only while it has no Match (Void ones don't count). Its Roster goes with it.
 */
export async function deleteUnusedEvent(
  tx: Pick<Prisma.TransactionClient, "event" | "match">,
  name: string,
  userId: string,
): Promise<"deleted" | "not_found" | "not_yours" | "has_matches"> {
  const event = await tx.event.findUnique({ where: { nameKey: nameKey(name) } });
  if (!event) return "not_found";
  if (event.createdByUserId !== userId) return "not_yours";
  if ((await tx.match.count({ where: { tag: event.name, voidedAt: null } })) > 0) return "has_matches";
  await tx.event.delete({ where: { id: event.id } });
  return "deleted";
}
