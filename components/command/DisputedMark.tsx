import Link from "next/link";
import { StatusTag } from "@/components/StatusTag";
import type { FromTab } from "@/components/nav/from-tab";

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
