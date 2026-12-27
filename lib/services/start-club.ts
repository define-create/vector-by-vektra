// Starting a Club (#83, ADR 0005). There's no form: an Account in no Club
// starts one by recording its first Match, Guests included, and a Member of a
// Club can start another from the switcher. The Club is named after the
// person ("Ed's games"), set to their phone's time zone, and they're its
// Admin. Its join link is made the first time an Admin opens it.

import type { Prisma } from "@/app/generated/prisma/client";
import { CLUB_NOT_GONE } from "@/lib/clubs";
import { isGuest } from "@/lib/guests";
import { CLUB_TIME_ZONE } from "@/lib/time/club-day";

/** Clubs an Account may start while a Guest, and once it has an email, unless the Vector Team sets its own. */
export const GUEST_CLUB_LIMIT = 1;
export const CLUB_LIMIT = 3;

/** The Account starting a Club. */
export interface Starter {
  id: string;
  displayName: string;
  guestSince: Date | null;
  clubLimit: number | null;
}

/** The time zone the phone sent, if it's a real one; New York's otherwise. */
export function clubTimeZone(value: unknown): string {
  if (typeof value !== "string" || !value) return CLUB_TIME_ZONE;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return value;
  } catch {
    return CLUB_TIME_ZONE;
  }
}

/** How many more Clubs the Account may start. Every Club it started counts, closed ones too. */
export async function clubsLeftToStart(db: Pick<Prisma.TransactionClient, "club">, account: Starter): Promise<number> {
  const limit = account.clubLimit ?? (isGuest(account) ? GUEST_CLUB_LIMIT : CLUB_LIMIT);
  // Closed Clubs count; deleted ones (#85) and those merged into another (#86) don't.
  const started = await db.club.count({ where: { createdByUserId: account.id, ...CLUB_NOT_GONE } });
  return Math.max(0, limit - started);
}

/** Why an Account can't start another Club. */
export function clubLimitMessage(account: Starter): string {
  return isGuest(account)
    ? "A Guest can start 1 Club. Add your email to start more."
    : "You've started as many Clubs as you can. Ask the Vector Team if you need more.";
}

/** Thrown by startClub when the Account has no Club left to start, so its transaction makes nothing. */
export class ClubLimitReached extends Error {
  constructor() {
    super("club_limit");
  }
}

/**
 * Creates the Club with the Account as its Admin, and opens it. Its Player,
 * if given, becomes a Member. Run it in the transaction that uses the Club,
 * so a save that fails creates no Club. Over the Club limit, it throws
 * ClubLimitReached.
 */
export async function startClub(
  tx: Pick<Prisma.TransactionClient, "club" | "clubRole" | "clubMember" | "user" | "$queryRaw">,
  account: Starter,
  club: { name: string; timeZone: string },
  playerId: string | null = null,
): Promise<{ id: string; name: string; timeZone: string }> {
  // The limit is counted again here, with the Account's row locked: of two
  // saves at once, the second counts after the first has started its Club.
  await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${account.id} FOR UPDATE`;
  if ((await clubsLeftToStart(tx, account)) < 1) throw new ClubLimitReached();

  const created = await tx.club.create({
    data: { name: club.name, timeZone: club.timeZone, createdByUserId: account.id },
    select: { id: true, name: true, timeZone: true },
  });
  await tx.clubRole.create({ data: { clubId: created.id, userId: account.id, role: "admin" } });
  if (playerId) await tx.clubMember.create({ data: { clubId: created.id, playerId } });
  await tx.user.update({ where: { id: account.id }, data: { openClubId: created.id } });
  return created;
}
