/**
 * The waitlist's one email (#92). People who left their email on the old
 * "Start your club, coming soon" form are told, once, that they can start
 * now. The nightly job sends it: each entry is dated once its email has gone,
 * and an entry with a date is never emailed again. A send that fails leaves
 * its entry undated, so the next night tries it again.
 *
 * Dev's waitlist is emptied by Refresh dev, and outside production every
 * email goes to the owner's test address (lib/email.ts).
 */

import { prisma } from "@/lib/db";
import { sendWaitlistOpenEmail } from "@/lib/email";

export async function emailWaitlist(now: Date = new Date()): Promise<{ sent: number; failed: number }> {
  const due = await prisma.waitlistEntry.findMany({
    where: { emailedAt: null },
    select: { id: true, email: true },
    orderBy: { createdAt: "asc" },
  });

  let sent = 0;
  let failed = 0;
  for (const { id, email } of due) {
    try {
      if (!(await sendWaitlistOpenEmail(email))) {
        failed++;
        continue;
      }
      // Dated only if it still has no date, so two runs at once can't both count it.
      const { count } = await prisma.waitlistEntry.updateMany({ where: { id, emailedAt: null }, data: { emailedAt: now } });
      if (count === 1) sent++;
    } catch (err) {
      // The address stays out of the logs.
      console.error(`[waitlist] Entry ${id} wasn't emailed:`, err instanceof Error ? err.message : err);
      failed++;
    }
  }
  return { sent, failed };
}
