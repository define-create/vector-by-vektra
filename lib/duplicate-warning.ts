/**
 * The sentence the Enter Match screen shows for a probable duplicate: who
 * recorded the earlier Match, when (in club time), and under which Event.
 */

import { clubMomentLabel } from "@/lib/time/club-day";

export interface EarlierMatchSummary {
  id: string;
  matchDate: string;
  event: string | null;
  recordedBy: string;
  recordedByYou: boolean;
}

export function duplicateWarningText(earlier: EarlierMatchSummary, now: Date = new Date()): string {
  const who = earlier.recordedByYou ? "You" : earlier.recordedBy;
  const event = earlier.event ? `, under ${earlier.event}` : "";
  return `${who} already recorded this Match ${clubMomentLabel(new Date(earlier.matchDate), now)}${event}.`;
}
