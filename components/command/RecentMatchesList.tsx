import { ButtonLink } from "@/components/Button";
import { MatchList, NO_MATCHES_YET } from "@/components/command/MatchList";
import { markedOnTop, type MatchMarks } from "@/lib/match-marks";
import { type LastMatch } from "@/lib/services/command";

/** Recent Matches shows this many of the newest (docs/design.md › Home). */
export const RECENT_MATCHES_SHOWN = 5;

const NO_MARKS: MatchMarks = new Map();

/** Your Matches, every Match, opened from Home so Home stays lit (#138). */
const YOUR_MATCHES_HREF = "/matches?from=home";

interface Props {
  /** The Player's Matches, newest first, with any marked Match older than the 5 newest. */
  matches: LastMatch[];
  /** The marks on the Matches that need the Player (#140). */
  marks?: MatchMarks;
  /** Whether tapping a row opens its Match's page. The Demo has no Match pages, so its rows don't. */
  opensMatches?: boolean;
  now?: Date;
}

/**
 * Home's Recent Matches (#137): the label, then the 5 newest Matches as Match rows in a list.
 * Tapping a row opens the Match's own page (#135), which has See the Matchup. See all, beside the
 * label, opens Your Matches (#138); the Demo has neither page, so it has no See all. A marked
 * Match older than the 5 newest goes on top of them while its mark lasts (#140).
 */
export function RecentMatchesList({ matches, marks = NO_MARKS, opensMatches = true, now = new Date() }: Props) {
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
        <p className="card text-small text-meta">{NO_MATCHES_YET}</p>
      ) : (
        <MatchList
          labelledBy="recent-matches"
          matches={markedOnTop(matches, marks, RECENT_MATCHES_SHOWN)}
          marks={marks}
          opensMatches={opensMatches}
          now={now}
        />
      )}
    </section>
  );
}
