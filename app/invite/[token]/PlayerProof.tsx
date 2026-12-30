import { List, ListRow } from "@/components/List";
import { StatusTag } from "@/components/StatusTag";
import { WinLossMark } from "@/components/WinLossMark";
import { matchesLabel } from "@/lib/match-words";
import { clubDateLabel } from "@/lib/time/club-day";

// Whose history an Invite offers (#130): the Player's card, then their recent Matches.

/** One of the Player's Matches, from their side of the net. */
export interface RecentMatch {
  date: Date;
  won: boolean;
  /** Their points first, a Game at a time: "11–7, 9–11". */
  score: string;
  partnerName: string | null;
  opponentNames: string[];
}

/**
 * The Player the Invite is for: the Nickname (20px bold) with an Unclaimed tag, the Rating as the
 * Big number, their Matches and Win Rate, then their latest results, oldest first.
 */
export function PlayerCard({ name, rating, matchCount, winPct, lastResults }: {
  name: string;
  rating: number;
  matchCount: number;
  winPct: number | null;
  /** Won or lost, oldest first. */
  lastResults: boolean[];
}) {
  return (
    <section className="card">
      <div className="flex items-center gap-2.5">
        <h2 className="min-w-0 truncate text-xl leading-7 font-bold text-ink">{name}</h2>
        <StatusTag>Unclaimed</StatusTag>
      </div>
      <p className="mt-3 flex items-baseline gap-2">
        <span className="text-big text-ink">{Math.round(rating).toLocaleString("en-US")}</span>
        <span className="text-small text-meta">Rating</span>
      </p>
      <p className="mt-1 text-[15px] leading-5 text-sub">
        {matchesLabel(matchCount)}
        {winPct != null && ` · ${winPct}% Win Rate`}
      </p>
      {lastResults.length > 0 && (
        <div className="mt-3.5 flex items-center gap-2.5 border-t border-hairline pt-3.5">
          <span className="text-caption text-meta">Last {lastResults.length}</span>
          <div className="flex gap-1.5">
            {lastResults.map((won, i) => (
              <WinLossMark key={i} won={won} />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

/** The Player's latest Matches, newest first: the result, the score with the partner, then who they played and when. */
export function RecentMatches({ matches }: { matches: RecentMatch[] }) {
  const now = new Date();
  return (
    <section>
      <p id="recent-matches" className="mb-2.5 text-label text-meta">
        Recent Matches
      </p>
      <List labelledBy="recent-matches">
        {matches.map((m, i) => (
          <ListRow key={i}>
            <WinLossMark won={m.won} />
            <div className="min-w-0 flex-1">
              <p className="text-[15px] leading-5 font-medium text-ink">
                {m.score}
                {m.partnerName && (
                  <>
                    {" "}
                    <span className="font-normal text-meta">with</span> {m.partnerName}
                  </>
                )}
              </p>
              <p className="mt-0.5 truncate text-caption text-meta">
                vs {m.opponentNames.join(" & ")} · {clubDateLabel(m.date, now)}
              </p>
            </div>
          </ListRow>
        ))}
      </List>
    </section>
  );
}
