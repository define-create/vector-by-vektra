import { LeaderboardTable } from "@/components/events/LeaderboardTable";
import { type ClubHome } from "@/lib/services/club-home";

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" });
}

/**
 * The Club on a new Player's Home (#71), so it's never empty: the Leaderboard
 * of its latest Event and its most recent Matches. All of it is real.
 */
export function ClubSnapshot({ clubName, home }: { clubName: string; home: ClubHome }) {
  const { latestEvent, recentMatches } = home;

  return (
    <div className="px-5 pt-5 pb-2 flex flex-col gap-4">
      <p className="text-xs font-medium uppercase tracking-widest text-zinc-500">{clubName}</p>

      {recentMatches.length === 0 && <p className="text-sm text-zinc-500">No Matches in the Club yet.</p>}

      {latestEvent && (
        <section aria-label="Leaderboard">
          <p className="text-sm text-zinc-400 mb-2">
            {latestEvent.name} · {formatDate(latestEvent.date)}
          </p>
          <LeaderboardTable players={latestEvent.leaderboard} />
        </section>
      )}

      {recentMatches.length > 0 && (
        <section aria-label="Recent Matches">
          <p className="text-sm uppercase tracking-widest text-zinc-500 mb-2">Recent Matches</p>
          <div className="rounded-xl bg-zinc-800">
            {recentMatches.map((m, i) => (
              <div
                key={m.id}
                className={`flex items-center gap-2 px-4 py-2.5${i > 0 ? " border-t border-zinc-700/50" : ""}`}
              >
                <span className="text-sm text-zinc-500 tabular-nums shrink-0">{formatDate(m.matchDate)}</span>
                <span className="text-sm flex-1 min-w-0">
                  <span className="text-emerald-400">{m.winners.join(" & ")}</span>
                  <span className="text-zinc-500"> beat </span>
                  <span className="text-zinc-400">{m.losers.join(" & ")}</span>
                </span>
                <span className="text-sm text-zinc-500 tabular-nums shrink-0">{m.score}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
