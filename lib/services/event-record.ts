/**
 * The Event rows behind Tags (spec #15, "Domain and schema"). Matches link to
 * their Event by its name, in Match.tag, so a Match must always be saved with
 * the Event's own spelling: these functions return it.
 */

import { NextResponse } from "next/server";
import type { Prisma } from "@/app/generated/prisma/client";
import { nameKey, normaliseName } from "@/lib/name-key";
import { todaysMatches, type EventClub } from "@/lib/services/event-choice";
import { addToRoster, moveRosterEntries } from "@/lib/services/roster";

type EventDb = Pick<Prisma.TransactionClient, "event">;

/**
 * A Tag another Club already uses (#81). Tags are unique within a Club, and
 * until a later release (ADR 0002) also across Clubs.
 */
export class TagTaken extends Error {
  /** The name as the Recorder typed it, tidied: never the other Club's spelling. */
  readonly eventName: string;

  constructor(typed: string) {
    const eventName = normaliseName(typed);
    super(takenMessage(eventName));
    this.eventName = eventName;
  }
}

const takenMessage = (eventName: string, nextStep = "Choose another name.") =>
  `Another Club already has an Event called “${eventName}”. ${nextStep}`;

/**
 * What a route answers for TagTaken. On Enter Match the Event is the chip at
 * the top, far from the message, so that screen's reply says where to go.
 */
export const tagTakenReply = (err: TagTaken, nextStep?: string) =>
  NextResponse.json({ error: "tag_taken", message: takenMessage(err.eventName, nextStep) }, { status: 409 });

/** The Event with this name key, and its Club. */
const eventByKey = (db: EventDb, key: string) =>
  db.event.findUnique({ where: { nameKey: key }, select: { id: true, name: true, clubId: true, createdByUserId: true } });

/** The Club's Event for a typed Tag, ignoring case and spaces; another Club's is none (#81). */
async function clubEvent(db: EventDb, typed: string, clubId: string) {
  const event = await eventByKey(db, nameKey(typed));
  return event?.clubId === clubId ? event : null;
}

/** The Club's existing Event's name for a typed Tag, ignoring case and spaces, or the Tag tidied up. */
export async function findEventName(db: EventDb, typed: string, clubId: string): Promise<string> {
  return (await clubEvent(db, typed, clubId))?.name ?? normaliseName(typed);
}

/**
 * Like findEventName, and creates the Event in the Club on first use. Throws
 * TagTaken for a name another Club uses. Run it in the transaction that saves
 * the Tag.
 */
export async function ensureEvent(tx: EventDb, typed: string, userId: string, clubId: string): Promise<string> {
  const name = normaliseName(typed);
  const key = nameKey(typed);
  const existing = await eventByKey(tx, key);
  if (existing && existing.clubId !== clubId) throw new TagTaken(name);
  if (existing) return existing.name;

  // Two Recorders can use a new Event at the same moment: the second insert is
  // skipped, and the first one's spelling is read back.
  await tx.event.createMany({ data: [{ name, nameKey: key, createdByUserId: userId, clubId }], skipDuplicates: true });
  const created = await eventByKey(tx, key);
  if (created && created.clubId !== clubId) throw new TagTaken(name);
  return created?.name ?? name;
}

/**
 * Renames an Event and the Tag on its Matches. Renaming onto another existing
 * Event merges the two, Rosters included, under that Event's name.
 */
export async function renameEvent(
  tx: Pick<Prisma.TransactionClient, "event" | "match" | "rosterEntry">,
  from: string,
  to: string,
  clubId: string,
): Promise<{ name: string; matchesUpdated: number; merged: boolean }> {
  const toKey = nameKey(to);
  const source = await clubEvent(tx, from, clubId);
  // The same key on both sides only changes the spelling.
  const target = toKey === nameKey(from) ? null : await eventByKey(tx, toKey);
  if (target && target.clubId !== clubId) throw new TagTaken(to);
  const name = target?.name ?? normaliseName(to);

  // A Tag saved before Events were records can lack a row: its first Match says who started it.
  const firstMatch =
    source || target
      ? null
      : await tx.match.findFirst({
          where: { clubId, tag: from, voidedAt: null },
          orderBy: { createdAt: "asc" },
          select: { enteredByUserId: true, createdAt: true },
        });

  const { count } = await tx.match.updateMany({
    where: { clubId, tag: { in: [...new Set([from, source?.name ?? from])] }, voidedAt: null },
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
      data: { name, nameKey: toKey, createdByUserId: firstMatch.enteredByUserId, createdAt: firstMatch.createdAt, clubId },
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
  club: EventClub,
): Promise<{ event: string | null; moved: number }> {
  const matches = await tx.match.findMany({
    where: todaysMatches(from && (await findEventName(tx, from, club.id)), now, club, userId),
    select: { id: true, participants: { select: { playerId: true } } },
  });
  if (matches.length === 0) return { event: to && (await findEventName(tx, to, club.id)), moved: 0 };

  const event = to && (await ensureEvent(tx, to, userId, club.id));
  const { count } = await tx.match.updateMany({
    where: { id: { in: matches.map((m) => m.id) }, voidedAt: null },
    data: { tag: event },
  });
  if (event) {
    const played = matches.flatMap((m) => m.participants.map((p) => p.playerId));
    await addToRoster(tx, event, played, userId, "recorded", club.id);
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
  clubId: string,
): Promise<"deleted" | "not_found" | "not_yours" | "has_matches"> {
  const event = await clubEvent(tx, name, clubId);
  if (!event) return "not_found";
  if (event.createdByUserId !== userId) return "not_yours";
  if ((await tx.match.count({ where: { clubId, tag: event.name, voidedAt: null } })) > 0) return "has_matches";
  await tx.event.delete({ where: { id: event.id } });
  return "deleted";
}
