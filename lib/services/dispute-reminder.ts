/**
 * The daily reminder to Admins about Disputes nobody has settled (#52). It
 * runs with the nightly job. A Dispute is never settled automatically: the
 * reminder comes every day until someone does.
 */

import { prisma } from "@/lib/db";
import { sendDisputeReminder } from "@/lib/email";
import { listOpenDisputes } from "@/lib/services/disputes";
import { clubShortDate } from "@/lib/time/club-day";

const DAY_MS = 24 * 60 * 60 * 1000;

/** A Dispute is in the reminder once it has been open for more than this. */
export const REMIND_AFTER_MS = DAY_MS;

/** Emails the Admins when a Dispute has been open more than a day. Returns how many were listed. */
export async function remindAdminsOfOpenDisputes(now: Date = new Date()): Promise<number> {
  const waiting = await listOpenDisputes(new Date(now.getTime() - REMIND_AFTER_MS));
  if (waiting.length === 0) return 0;

  const admins = await prisma.user.findMany({ where: { role: "admin" }, select: { email: true } });
  await sendDisputeReminder({
    disputes: waiting.map((d) => ({
      event: d.match.event,
      recordedBy: d.match.recordedBy,
      recordedResult: d.match.result,
      raisedBy: d.raisedBy,
      raisedOn: clubShortDate(d.raisedAt),
      daysOpen: Math.max(1, Math.floor((now.getTime() - d.raisedAt.getTime()) / DAY_MS)),
      proposedResult: d.proposed,
    })),
    adminEmails: admins.map((a) => a.email),
  });
  return waiting.length;
}
