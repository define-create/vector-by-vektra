import DisputedMark from "@/components/command/DisputedMark";
import { List } from "@/components/List";
import { MatchRow } from "@/components/MatchRow";
import { type LastMatch } from "@/lib/services/command";

/** Recent Matches shows this many of the newest (docs/design.md › Home). */
export const RECENT_MATCHES_SHOWN = 5;

interface Props {
  /** The Player's Matches, newest first. */
  matches: LastMatch[];
  /** The Matches with an open Dispute. */
  disputedIds?: string[];
  /** Whether tapping a row opens its Match's page. The Demo has no Match pages, so its rows don't. */
  opensMatches?: boolean;
  now?: Date;
}

/**
 * Home's Recent Matches (#137): the label, then the 5 newest Matches as Match rows in a list.
 * Tapping a row opens the Match's own page (#135), which has See the Matchup.
 */
export function RecentMatchesList({ matches, disputedIds = [], opensMatches = true, now = new Date() }: Props) {
  return (
    <section>
      <p id="recent-matches" className="mb-2.5 text-label text-meta">
        Recent Matches
      </p>
      {matches.length === 0 ? (
        <p className="card text-small text-meta">Your Matches appear here once you record one.</p>
      ) : (
        <List labelledBy="recent-matches">
          {matches.slice(0, RECENT_MATCHES_SHOWN).map((m) => (
            <MatchRow
              key={m.id}
              match={m}
              href={opensMatches ? `/match/${m.id}?from=home` : null}
              now={now}
              mark={disputedIds.includes(m.id) && <DisputedMark matchId={m.id} linked={false} />}
            />
          ))}
        </List>
      )}
    </section>
  );
}
