/**
 * The correction window: a Recorder can fix their own Match until the end of
 * the Club Day on which it was recorded (midnight, club time). After that, a
 * fix needs a Dispute or an Admin.
 */

import { startOfNextClubDay } from "@/lib/time/club-day";

/** When the Recorder can no longer fix a Match recorded at `recordedAt`. */
export function correctionWindowEnd(recordedAt: Date): Date {
  return startOfNextClubDay(recordedAt);
}

export function isCorrectionWindowOpen(recordedAt: Date, now: Date = new Date()): boolean {
  return now < correctionWindowEnd(recordedAt);
}
