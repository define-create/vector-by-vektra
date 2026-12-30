import DisputedMark from "@/components/command/DisputedMark";
import { ButtonLink } from "@/components/Button";
import { List } from "@/components/List";
import { MatchRow } from "@/components/MatchRow";
import { type LastMatch } from "@/lib/services/command";
import { clubMonthLabel } from "@/lib/time/club-day";

/** How many Matches Your Matches shows at first, and how many more Show more adds. */
export const YOUR_MATCHES_PAGE = 30;

interface Props {
  /** The Matches shown, newest first. */
  matches: LastMatch[];
  /** Whether there are older Matches still to show. */
  hasMore: boolean;
  /** How many Matches the page asked for. */
  shown: number;
  /** The Matches with an open Dispute. */
  disputedIds?: string[];
  now?: Date;
}

/** The Matches in runs by the club's month, in the order given. */
function byMonth(matches: LastMatch[]): { month: string; matches: LastMatch[] }[] {
  const months: { month: string; matches: LastMatch[] }[] = [];
  for (const m of matches) {
    const month = clubMonthLabel(new Date(m.matchDate));
    const last = months.at(-1);
    if (last?.month === month) last.matches.push(m);
    else months.push({ month, matches: [m] });
  }
  return months;
}

/**
 * Your Matches (#138): every Match by month, newest first, each month's name a Label above a list
 * of Match rows. Show more ends the page while there are older Matches. It replaces the address
 * rather than adding one, so Back still returns to Home, and a Match opened from here comes back
 * to the same Matches.
 */
export function YourMatchesList({ matches, hasMore, shown, disputedIds = [], now = new Date() }: Props) {
  if (matches.length === 0) {
    return <p className="card text-small text-meta">Your Matches appear here once you record one.</p>;
  }
  return (
    <div className="flex flex-col gap-6">
      {byMonth(matches).map(({ month, matches: inMonth }, i) => (
        <section key={month}>
          <p id={`month-${i}`} className="mb-2.5 text-label text-meta">
            {month}
          </p>
          <List labelledBy={`month-${i}`}>
            {inMonth.map((m) => (
              <MatchRow
                key={m.id}
                match={m}
                href={`/match/${m.id}?from=home`}
                now={now}
                mark={disputedIds.includes(m.id) && <DisputedMark matchId={m.id} linked={false} />}
              />
            ))}
          </List>
        </section>
      ))}
      {hasMore && (
        <ButtonLink href={`/matches?from=home&shown=${shown + YOUR_MATCHES_PAGE}`} replace scroll={false} kind="quiet" full>
          Show more
        </ButtonLink>
      )}
    </div>
  );
}
