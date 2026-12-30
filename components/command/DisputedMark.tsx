import Link from "next/link";
import type { FromTab } from "@/components/nav/from-tab";

/** Small amber pill, for what's new or needs attention. */
export const amberPill =
  "shrink-0 rounded-full border border-amber-500/60 bg-amber-950/60 px-2 py-0.5 text-xs font-bold text-amber-300";

/**
 * Beside a Match with an open Dispute. Opens the Match, which shows the proposed result, with the
 * tab it is on still lit; inside a row that already opens the Match, it is only the mark.
 */
export default function DisputedMark({ matchId, linked = true, from = "home" }: { matchId: string; linked?: boolean; from?: FromTab }) {
  if (!linked) return <span className={`${amberPill} inline-block`}>Disputed</span>;
  return (
    <Link href={`/match/${matchId}?from=${from}`} className={`${amberPill} inline-block`}>
      Disputed
    </Link>
  );
}
