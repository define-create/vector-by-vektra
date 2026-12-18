import Link from "next/link";

/** Small amber pill, for what's new or needs attention. */
export const amberPill =
  "shrink-0 rounded-full border border-amber-500/60 bg-amber-950/60 px-2 py-0.5 text-xs font-bold text-amber-300";

/** Beside a Match with an open Dispute. Opens the Match, which shows the proposed result. */
export default function DisputedMark({ matchId }: { matchId: string }) {
  return (
    <Link href={`/match/${matchId}`} className={`${amberPill} inline-block`}>
      Disputed
    </Link>
  );
}
