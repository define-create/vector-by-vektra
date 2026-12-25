/**
 * An Event's Roster: the Players expected or present, shared by every Recorder
 * (spec #15, "Roster entry"). It's only a shortcut for choosing names: changing
 * it never touches a Match.
 */

import type { Prisma, PrismaClient, RosterSource } from "@/app/generated/prisma/client";
import { nameKey } from "@/lib/name-key";

type Db = Pick<PrismaClient, "event" | "rosterEntry">;
type Tx = Pick<Prisma.TransactionClient, "event" | "rosterEntry">;

export interface RosterPlayer {
  id: string;
  displayName: string;
  /** Joined by being recorded in a Match, not added by hand. */
  recorded: boolean;
  /** The Player of the Account asking. */
  you: boolean;
}

/** The Club's Event's Roster by name (#81). Empty for an Event that isn't created yet, or is another Club's. */
export async function readRoster(db: Db, event: string, userId: string, clubId: string): Promise<RosterPlayer[]> {
  const entries = await db.rosterEntry.findMany({
    where: { event: { nameKey: nameKey(event), clubId }, player: { deletedAt: null } },
    select: { source: true, player: { select: { id: true, displayName: true, userId: true } } },
  });
  return entries
    .map(({ source, player }) => ({
      id: player.id,
      displayName: player.displayName,
      recorded: source === "recorded",
      you: player.userId === userId,
    }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName) || a.id.localeCompare(b.id));
}

/** Adds Players to the Club's existing Event's Roster. Anyone already on it stays as they are. */
export async function addToRoster(
  tx: Tx,
  event: string,
  playerIds: string[],
  userId: string,
  source: RosterSource,
  clubId: string,
): Promise<void> {
  const row = await tx.event.findUnique({ where: { nameKey: nameKey(event) }, select: { id: true, clubId: true } });
  if (!row || row.clubId !== clubId || playerIds.length === 0) return;
  await tx.rosterEntry.createMany({
    data: [...new Set(playerIds)].map((playerId) => ({ eventId: row.id, playerId, addedByUserId: userId, source })),
    skipDuplicates: true,
  });
}

/** The Players on the Club's Event's Roster, for copying it. */
export async function rosterPlayerIds(tx: Tx, event: string, clubId: string): Promise<string[]> {
  const entries = await tx.rosterEntry.findMany({
    where: { event: { nameKey: nameKey(event), clubId }, player: { deletedAt: null } },
    select: { playerId: true },
  });
  return entries.map((e) => e.playerId);
}

/** Moves Roster entries between Events or Players, leaving behind those the target already has. */
export async function moveRosterEntries(
  tx: Pick<Prisma.TransactionClient, "rosterEntry">,
  key: "eventId" | "playerId",
  from: string,
  to: string,
): Promise<void> {
  const other = key === "eventId" ? "playerId" : "eventId";
  const kept = await tx.rosterEntry.findMany({ where: { [key]: to }, select: { eventId: true, playerId: true } });
  await tx.rosterEntry.updateMany({
    where: { [key]: from, [other]: { notIn: kept.map((e) => e[other]) } },
    data: { [key]: to },
  });
}
