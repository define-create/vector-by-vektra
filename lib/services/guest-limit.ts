// The Guest limit (#62): a Guest records at most 3 Matches per Club Day in
// each Club, until they add an email. Counted from the database, not the
// hourly limiter, which still applies on top.

import { prisma } from "@/lib/db";
import { startOfClubDay } from "@/lib/time/club-day";

export const GUEST_MATCHES_PER_CLUB_DAY = 3;

/**
 * How many more Matches this Guest can record in this Club today: those they
 * recorded there since the Club Day began, in the Club's time zone, count.
 * A Void Match still counts, so Voiding one never frees a place; a correction
 * doesn't, as it only replaces a Match, so correcting never uses up another.
 * Nor does a Match its Recorder took back with Undo (#149), so the fix can be
 * saved: no more than 3 a day still count.
 */
export async function guestMatchesLeftToday(guestUserId: string, clubId: string, now: Date): Promise<number> {
  const club = await prisma.club.findUnique({ where: { id: clubId }, select: { timeZone: true } });
  const since = startOfClubDay(now, club?.timeZone);
  // An Undo comes after its Match, so one of today's Matches was undone today too.
  const undone = await prisma.auditEvent.findMany({
    where: { actionType: "undo_match", adminUserId: guestUserId, createdAt: { gte: since } },
    select: { entityId: true },
  });
  const recorded = await prisma.match.count({
    where: {
      enteredByUserId: guestUserId,
      clubId,
      replacesMatchId: null,
      createdAt: { gte: since },
      ...(undone.length > 0 && { id: { notIn: undone.map((e) => e.entityId) } }),
    },
  });
  return Math.max(0, GUEST_MATCHES_PER_CLUB_DAY - recorded);
}

/** The refusal's words when a group of `count` Matches would go over (`left` remain today). */
export function guestLimitMessage(left: number, count: number): string {
  const keepGoing = "Add your email to keep going.";
  if (left === 0) {
    return `A Guest can record ${GUEST_MATCHES_PER_CLUB_DAY} Matches a day, and you've recorded them all today. ${keepGoing}`;
  }
  const leftText = `${left} more ${left === 1 ? "Match" : "Matches"}`;
  return `You can record ${leftText} today as a Guest, and this is ${count}. ${keepGoing}`;
}
