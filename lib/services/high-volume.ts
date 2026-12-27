// Recording many Matches in an hour (spec #15): past the tenth, each Match is
// flagged for the open Club's Admins, who are emailed once an hour per Account.

import { prisma } from "@/lib/db";
import { sendFlagNotification } from "@/lib/email";
import { counterKey, redis } from "@/lib/rate-limit";
import { adminEmails } from "@/lib/services/club-roles";

/**
 * Flags each Match past the tenth one an Account records in an hour, and emails
 * the open Club's Admins once an hour per Account. Failures here never block the save.
 */
export async function flagHighVolume(userId: string, clubId: string, created: { id: string; matchDate: Date }[]) {
  try {
    const anomalyKey = counterKey(`match-anomaly:${userId}`);
    const notifKey = counterKey(`flag-notif:${userId}`);
    let notified = false;
    for (const match of created) {
      const count = await redis.incr(anomalyKey);
      if (count === 1) await redis.expire(anomalyKey, 3600);
      if (count <= 10) continue;

      await prisma.match.update({
        where: { id: match.id },
        data: { flaggedAt: new Date(), flagReason: "anomaly:high_volume" },
      });

      if (notified || (await redis.exists(notifKey))) {
        notified = true;
        continue;
      }
      const admins = await adminEmails(prisma, clubId);
      const user = await prisma.user.findUnique({ where: { id: userId }, select: { handle: true, displayName: true } });
      if (admins.length > 0 && user) {
        await sendFlagNotification({
          flaggedUserHandle: user.handle,
          flaggedUserDisplayName: user.displayName,
          matchId: match.id,
          matchDate: match.matchDate,
          matchCountInWindow: count,
          adminEmails: admins,
        });
      }
      await redis.set(notifKey, "1", { ex: 3600 });
      notified = true;
    }
  } catch (err) {
    console.error(`[high volume] Anomaly detection error (non-fatal):`, err);
  }
}
