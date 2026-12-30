import Link from "next/link";
import { StatusTag } from "@/components/StatusTag";
import type { FromTab } from "@/components/nav/from-tab";

/** Small amber pill, for what's new or needs attention. */
export const amberPill =
  "shrink-0 rounded-full border border-amber-500/60 bg-amber-950/60 px-2 py-0.5 text-xs font-bold text-amber-300";

/**
 * Beside a Match with an open Dispute, in a list whose rows don't open the Match: the Warning
 * status tag (#140), linking to the Match, which shows the proposed result, with the tab it is on
 * still lit. A Match row has its own Disputed mark inside the row.
 */
export default function DisputedMark({ matchId, from = "home" }: { matchId: string; from?: FromTab }) {
  return (
    <Link href={`/match/${matchId}?from=${from}`} className="inline-flex align-middle">
      <StatusTag tone="warning">Disputed</StatusTag>
    </Link>
  );
}
