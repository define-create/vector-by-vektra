import DisputedMark from "@/components/command/DisputedMark";
import { ButtonLink } from "@/components/Button";
import { List } from "@/components/List";
import { MatchRow } from "@/components/MatchRow";
import { type LastMatch } from "@/lib/services/command";

/** Recent Matches shows this many of the newest (docs/design.md › Home). */
export const RECENT_MATCHES_SHOWN = 5;

/** Your Matches, every Match, opened from Home so Home stays lit (#138). */
export const YOUR_MATCHES_HREF = "/matches?from=home";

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
 * Tapping a row opens the Match's own page (#135), which has See the Matchup. See all, beside the
 * label, opens Your Matches (#138); the Demo has neither page, so it has no See all.
 */
export function RecentMatchesList({ matches, disputedIds = [], opensMatches = true, now = new Date() }: Props) {
  return (
    <section>
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <p id="recent-matches" className="text-label text-meta">
          Recent Matches
        </p>
        {opensMatches && matches.length > 0 && (
          <ButtonLink href={YOUR_MATCHES_HREF} kind="quiet" small className="-my-2.5">
            See all
          </ButtonLink>
        )}
      </div>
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
