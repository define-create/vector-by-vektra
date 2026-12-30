import { WinLossMark } from "@/components/WinLossMark";

export type ScoreboardTeam = {
  won: boolean;
  /** The two Players, each with their Rating change from this Match, when the Ratings have it. */
  players: { id: string; name: string; change: number | null }[];
  /** The Team's points in each Game, in order. */
  points: number[];
};

/** A Rating change as "+12" or "−10", with a real minus sign. */
function signed(change: number): string {
  const r = Math.round(change);
  return r >= 0 ? `+${r}` : `−${-r}`;
}

/** One Game's column is 34px wide, so up to 3 Games fit beside the names on a phone. */
const COLUMN = "w-8.5 shrink-0 text-center";

/**
 * A Match's scoreboard (docs/design.md › A Match's page): a card with a row for each Team, winners
 * first. Each row has the round W or L, the two Nicknames with their Rating changes, and the
 * Team's points, brighter for the winners. A Match of more than one Game has a column for each
 * Game instead, under "Game" and the Game numbers, with each Game's winning points brighter.
 */
export function Scoreboard({ teams }: { teams: [ScoreboardTeam, ScoreboardTeam] }) {
  const games = teams[0].points.length;
  return (
    <section aria-label="Scoreboard" className="card p-0">
      {games > 1 && (
        <div className="flex items-center gap-3 px-4 pt-3">
          <span className="flex-1 text-right text-label text-meta">Game</span>
          {teams[0].points.map((_, g) => (
            <span key={g} className={`${COLUMN} text-label text-meta`}>
              {g + 1}
            </span>
          ))}
        </div>
      )}
      <ul className="divide-y divide-hairline">
        {teams.map((team, t) => (
          <li key={team.players.map((p) => p.id).join()} className="flex items-center gap-3 px-4 py-3.5">
            <WinLossMark won={team.won} big />
            <div className="min-w-0 flex-1">
              {team.players.map((p) => (
                <p key={p.id} className="text-[15px] leading-5.5">
                  <span className={team.won ? "font-semibold text-ink" : "text-sub"}>{p.name}</span>
                  {p.change != null && (
                    <>
                      {" "}
                      <span className={`text-caption font-medium ${p.change >= 0 ? "text-win" : "text-loss"}`}>{signed(p.change)}</span>
                    </>
                  )}
                </p>
              ))}
            </div>
            {games > 1 ? (
              team.points.map((points, g) => {
                const wonGame = points > teams[1 - t].points[g];
                return (
                  <span key={g} className={`${COLUMN} text-[22px] leading-7 tabular-nums ${wonGame ? "font-bold text-ink" : "font-medium text-meta"}`}>
                    {points}
                  </span>
                );
              })
            ) : (
              <span className={`text-[28px] leading-8 font-bold tabular-nums ${team.won ? "text-ink" : "text-meta"}`}>{team.points[0]}</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
