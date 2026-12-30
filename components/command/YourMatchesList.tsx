import { ButtonLink } from "@/components/Button";
import { MatchList, NO_MATCHES_YET } from "@/components/command/MatchList";
import { NO_MARKS, type MatchMarks } from "@/lib/match-marks";
import { type LastMatch } from "@/lib/services/command";
import { clubMonthLabel } from "@/lib/time/club-day";

/** How many Matches Your Matches shows at first, and how many more Show more adds. */
export const YOUR_MATCHES_PAGE_SIZE = 30;

interface Props {
  /** The Matches shown, newest first. */
  matches: LastMatch[];
  /** Whether there are older Matches still to show. */
  hasMore: boolean;
  /** How many Matches the page asked for; Show more asks for 30 more. */
  shown: number;
  /** The tab that opened the page (`from`), or none from outside the app; Show more keeps it. */
  openedFrom?: string;
  /** The marks on the Matches that need the Player, shown in place (#140). */
  marks?: MatchMarks;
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
export function YourMatchesList({ matches, hasMore, shown, openedFrom, marks = NO_MARKS, now = new Date() }: Props) {
  if (matches.length === 0) return <p className="card text-small text-meta">{NO_MATCHES_YET}</p>;
  // Opened from outside the app, Show more stays that way, so Back still never leaves Vector.
  const more = new URLSearchParams({ ...(openedFrom ? { from: openedFrom } : {}), shown: String(shown + YOUR_MATCHES_PAGE_SIZE) });
  return (
    <div className="flex flex-col gap-6">
      {byMonth(matches).map(({ month, matches: inMonth }, i) => (
        <section key={month}>
          <p id={`month-${i}`} className="mb-2.5 text-label text-meta">
            {month}
          </p>
          <MatchList labelledBy={`month-${i}`} matches={inMonth} marks={marks} now={now} />
        </section>
      ))}
      {hasMore && (
        <ButtonLink href={`/matches?${more}`} replace scroll={false} kind="quiet" full>
          Show more
        </ButtonLink>
      )}
    </div>
  );
}
