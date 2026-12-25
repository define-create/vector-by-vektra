/**
 * When Home asks a Guest Admin to add their email (#84): a Club whose only
 * Admin is a Guest depends on one phone. Home asks from the first Club Day
 * after the one the Club was made on; the phone keeps whether it was asked,
 * so it's asked once per Club. It never blocks anything.
 */

import type { PrismaClient } from "@/app/generated/prisma/client";
import { isGuest } from "@/lib/guests";
import { isAdminOf } from "@/lib/services/club-roles";
import { clubDayKey } from "@/lib/time/club-day";

type Db = Pick<PrismaClient, "user" | "clubRole" | "club">;

export async function guestAdminEmailAsk(
  db: Db,
  userId: string,
  clubId: string,
  now: Date,
): Promise<{ clubId: string; clubName: string } | null> {
  const account = await db.user.findUnique({ where: { id: userId }, select: { guestSince: true } });
  if (!account || !isGuest(account)) return null;
  if (!(await isAdminOf(db, userId, clubId))) return null;

  const club = await db.club.findUnique({ where: { id: clubId }, select: { id: true, name: true, createdAt: true, timeZone: true } });
  if (!club || clubDayKey(now, club.timeZone) === clubDayKey(club.createdAt, club.timeZone)) return null;
  return { clubId: club.id, clubName: club.name };
}
