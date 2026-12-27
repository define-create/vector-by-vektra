import { type EventPlayer } from "@/lib/services/events";
import { PlayerBadges } from "@/components/players/PlayerBadges";

interface LeaderboardTableProps {
  players: EventPlayer[];
}

export function LeaderboardTable({ players }: LeaderboardTableProps) {
  return (
    <div>
      <p className="text-sm uppercase tracking-widest text-zinc-500 mb-2">Leaderboard</p>
      <div className="rounded-xl bg-zinc-800">
        {players.length === 0 ? (
          <p className="px-4 py-3 text-sm text-zinc-500">No players yet.</p>
        ) : (
          players.map((player, i) => (
            <div
              key={player.id}
              className={`flex items-center gap-3 px-4 py-2.5${i > 0 ? " border-t border-zinc-700/50" : ""}`}
            >
              {/* Rank — "T2" when tied */}
              <span className="text-sm tabular-nums text-zinc-500 w-8 shrink-0 text-right">
                {player.tied ? `T${player.rank}` : player.rank}
              </span>

              {/* Name, then their Badges close beside it (#90) */}
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="text-sm text-zinc-200 min-w-0 truncate">
                  {player.displayName}
                </span>
                <PlayerBadges name={player.displayName} badges={player.badges} className="shrink-0 pr-2.5" />
              </span>
              <span className="flex-1" />

              {/* W / L */}
              <span className="text-sm tabular-nums text-emerald-400 shrink-0">
                {player.wins}W
              </span>
              <span className="text-sm tabular-nums text-rose-400 shrink-0">
                {player.losses}L
              </span>

              {/* Rating */}
              <span className="text-sm tabular-nums text-zinc-400 shrink-0 w-12 text-right">
                {Math.round(player.rating)}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
