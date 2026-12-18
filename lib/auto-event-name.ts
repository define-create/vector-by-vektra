import { normaliseName } from "@/lib/name-key";
import { clubDayKey } from "@/lib/time/club-day";

/** The Event used when none was chosen or set up: "MM/DD · <Recorder's name>", dated by the Club Day. */
export function autoEventName(now: Date, recorder: string): string {
  const [, month, day] = clubDayKey(now).split("-");
  return normaliseName(`${month}/${day} · ${recorder}`);
}
