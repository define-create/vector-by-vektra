import { List } from "@/components/List";
import { MatchRow } from "@/components/MatchRow";
import type { MatchMarks } from "@/lib/match-marks";
import { type LastMatch } from "@/lib/services/command";

/** What Recent Matches and Your Matches say before the first Match. */
export const NO_MATCHES_YET = "Your Matches appear here once you record one.";

/**
 * A list of the Player's Match rows, for Home's Recent Matches and Your Matches (#137, #138). Each
 * opens its Match's page in the Home tab, and a Match that needs the Player is marked in its row
 * (#140).
 */
export function MatchList({ labelledBy, matches, marks, opensMatches = true, now }: {
  /** The id of the Label that names the list. */
  labelledBy: string;
  matches: LastMatch[];
  marks: MatchMarks;
  /** Whether tapping a row opens its Match's page. The Demo has no Match pages, so its rows don't. */
  opensMatches?: boolean;
  now: Date;
}) {
  return (
    <List labelledBy={labelledBy}>
      {matches.map((m) => (
        <MatchRow
          key={m.id}
          match={m}
          href={opensMatches ? `/match/${m.id}?from=home` : null}
          now={now}
          mark={marks.get(m.id)}
        />
      ))}
    </List>
  );
}
