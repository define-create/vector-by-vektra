/**
 * Disputes nobody settles (#52). The nightly job reminds the Admins of each
 * one open for more than a day, once a day and 3 times at most; the last
 * reminder is marked final. The night after it, the Dispute expires: settled
 * by nobody, and the Match stays as recorded, so no Rating changes.
 */

import { prisma } from "@/lib/db";
import { adminEmails } from "@/lib/services/club-roles";
import { sendDisputeReminder } from "@/lib/email";
import { listOpenDisputes } from "@/lib/services/disputes";
import { markSettled } from "@/lib/services/settle-dispute";
import { clubShortDate } from "@/lib/time/club-day";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** A Dispute gets its first reminder once it has been open for more than this. */
export const REMIND_AFTER_MS = DAY_MS;

/** Reminders per Dispute; the last one is final. */
export const REMINDERS = 3;

/**
 * At most one step per Dispute in this time, so a job that runs twice in a
 * night sends no extra reminder and expires nothing early.
 */
const STEP_GAP_MS = 12 * HOUR_MS;

/** Expires the Disputes whose final reminder went out before tonight. Returns how many. */
export async function expireUnsettledDisputes(now: Date = new Date()): Promise<number> {
  const due = await prisma.dispute.findMany({
    where: { status: "open", remindersSent: { gte: REMINDERS }, lastRemindedAt: { lt: new Date(now.getTime() - STEP_GAP_MS) } },
    select: { id: true, matchId: true, match: { select: { clubId: true } } },
  });
  let expired = 0;
  for (const { id, matchId, match } of due) {
    const dispute = { id, matchId, clubId: match.clubId };
    // False when someone settled it meanwhile.
    if (await prisma.$transaction((tx) => markSettled(tx, dispute, null, "expired", null))) expired++;
  }
  return expired;
}

/**
 * Emails the Admins about the Disputes due a reminder tonight: one email per
 * Club, to the Admins of that Club (#82). Returns how many were listed.
 */
export async function remindAdminsOfOpenDisputes(now: Date = new Date()): Promise<number> {
  const due = await listOpenDisputes({
    raisedAt: { lt: new Date(now.getTime() - REMIND_AFTER_MS) },
    remindersSent: { lt: REMINDERS },
    OR: [{ lastRemindedAt: null }, { lastRemindedAt: { lt: new Date(now.getTime() - STEP_GAP_MS) } }],
  });
  if (due.length === 0) return 0;

  const byClub = new Map<string, typeof due>();
  for (const d of due) byClub.set(d.match.clubId, [...(byClub.get(d.match.clubId) ?? []), d]);
  for (const [clubId, disputes] of byClub) await remindClub(clubId, disputes, now);
  return due.length;
}

/** One Club's reminder, counted once sent, so an email that never went out is tried again tomorrow. */
async function remindClub(clubId: string, due: Awaited<ReturnType<typeof listOpenDisputes>>, now: Date) {
  const admins = await adminEmails(prisma, clubId);
  await sendDisputeReminder({
    club: due[0]!.match.club,
    disputes: due.map((d) => ({
      event: d.match.event,
      recordedBy: d.match.recordedBy,
      recordedResult: d.match.result,
      raisedBy: d.raisedBy,
      raisedOn: clubShortDate(d.raisedAt),
      daysOpen: Math.max(1, Math.floor((now.getTime() - d.raisedAt.getTime()) / DAY_MS)),
      proposedResult: d.proposed,
      final: d.remindersSent + 1 >= REMINDERS,
    })),
    adminEmails: admins,
  });
  await prisma.dispute.updateMany({
    where: { id: { in: due.map((d) => d.id) } },
    data: { remindersSent: { increment: 1 }, lastRemindedAt: now },
  });
}

/** Tonight's work: expire first, so a Dispute never gets a reminder and expires the same night. */
export async function runDisputeReminders(now: Date = new Date()): Promise<{ expired: number; reminded: number }> {
  const expired = await expireUnsettledDisputes(now);
  const reminded = await remindAdminsOfOpenDisputes(now);
  return { expired, reminded };
}
