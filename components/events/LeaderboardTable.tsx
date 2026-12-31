import { List, ListRow } from "@/components/List";
import { type EventPlayer } from "@/lib/services/events";
import { PlayerBadges } from "@/components/players/PlayerBadges";

interface LeaderboardTableProps {
  players: EventPlayer[];
  /** Under a label of its own, such as Home's "Your last Event" (#142), it has no "Leaderboard" label. */
  hideLabel?: boolean;
}

export function LeaderboardTable({ players, hideLabel = false }: LeaderboardTableProps) {
  return (
    <div>
      {!hideLabel && <p className="text-sm uppercase tracking-widest text-zinc-500 mb-2">Leaderboard</p>}
      {players.length === 0 ? (
        <p className="card text-small text-meta">Players appear here once a Match is recorded.</p>
      ) : (
        <List>
          {players.map((player) => (
            <ListRow key={player.id}>
              {/* Rank — "T2" when tied */}
              <span className="text-sm tabular-nums text-zinc-500 w-8 shrink-0 text-right">
                {player.tied ? `T${player.rank}` : player.rank}
              </span>

              {/* Name, then their Badges close beside it (#90) */}
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="text-sm text-zinc-200 min-w-0 truncate">
                  {player.displayName}
                </span>
                <PlayerBadges name={player.displayName} badges={player.badges} className="shrink-0" />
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
            </ListRow>
          ))}
        </List>
      )}
    </div>
  );
}
