import Link from "next/link";
import { ListRow, ListRowLink } from "@/components/List";
import { StatusTag } from "@/components/StatusTag";
import { WinLossMark } from "@/components/WinLossMark";
import { isRatingGain, ratingChangeLabel } from "@/lib/match-words";
import type { MatchMark } from "@/lib/match-marks";
import type { LastMatch } from "@/lib/services/command";
import { clubDateLabel, clubDayKey } from "@/lib/time/club-day";

/** When a Match was played, as a Match row says it: "Today", "Dec 12", or "Nov 28, 2025". */
function playedOn(date: Date, now: Date): string {
  return clubDayKey(date) === clubDayKey(now) ? "Today" : clubDateLabel(date, now);
}

/**
 * A Match row (docs/design.md › Cards, lists and sheets), used wherever a Player's Matches are
 * listed: the round W or L, the score "with" the partner, "vs" the opponents and the date below
 * it, then the Rating change. Both lines are cut short with "…", so long names never push the
 * change off a phone. Given href, the whole row opens the Match's page and ends in a chevron.
 * A Match that needs the Player has a third line (#140): "Edit · until midnight", whose Edit opens
 * the Edit screen, or the Disputed status tag. It goes in a List.
 */
export function MatchRow({ match, href, now, mark }: {
  match: LastMatch;
  href: string | null;
  now: Date;
  mark?: MatchMark;
}) {
  const words = (
    <>
      <span className="block truncate text-[15px] leading-5.5 font-medium text-ink">
        {match.score} <span className="font-normal text-meta">with</span> {match.partnerName}
      </span>
      <span className="mt-0.5 block truncate text-caption text-meta">
        vs {match.opponentNames.join(" & ")} · {playedOn(new Date(match.matchDate), now)}
      </span>
      {mark === "disputed" && (
        <span className="mt-1 block">
          <StatusTag tone="warning">Disputed</StatusTag>
        </span>
      )}
    </>
  );
  // Above the row's link, and only as wide as its words, so a tap on Edit opens the Edit screen
  // and a tap beside it still opens the Match's page.
  const edit = mark === "edit" && (
    <span className="relative mt-1 block w-fit text-caption text-meta">
      <Link href={`/enter/edit/${match.id}`} className="font-semibold text-action-text">
        Edit
      </Link>{" "}
      · until midnight
    </span>
  );
  const change = match.ratingDelta != null && (
    <span className={`shrink-0 text-[15px] font-semibold tabular-nums ${isRatingGain(match.ratingDelta) ? "text-win" : "text-loss"}`}>
      {ratingChangeLabel(match.ratingDelta)}
    </span>
  );

  return (
    <ListRow covered={href !== null}>
      <span className="flex min-w-0 flex-1 items-center gap-3">
        <WinLossMark won={match.outcome === "win"} big />
        <span className="min-w-0 flex-1">
          {href ? <ListRowLink href={href}>{words}</ListRowLink> : words}
          {edit}
        </span>
        {change}
      </span>
    </ListRow>
  );
}
