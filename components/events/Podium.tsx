import { type ReactNode } from "react";
import { type EventPlayer } from "@/lib/services/events";

interface PodiumProps {
  /** The full leaderboard; the podium picks out ranks 1–3 itself. */
  players: EventPlayer[];
  /** Shown at the right of the heading, such as Share (#106). */
  action?: ReactNode;
}

interface PodiumSlotProps {
  players: EventPlayer[];
  position: 1 | 2 | 3;
}

/** Tied players shown per step; the rest collapse into "+N more". */
const MAX_NAMES_PER_STEP = 3;

const HEIGHTS: Record<1 | 2 | 3, string> = {
  1: "h-20",
  2: "h-14",
  3: "h-10",
};
const MEDAL_LABEL: Record<1 | 2 | 3, string> = { 1: "Gold", 2: "Silver", 3: "Bronze" };
const MEDAL_COLOR: Record<1 | 2 | 3, string> = {
  1: "text-amber-400",
  2: "text-zinc-400",
  3: "text-orange-400",
};

function PodiumSlot({ players, position }: PodiumSlotProps) {
  const shown = players.slice(0, MAX_NAMES_PER_STEP);
  const hidden = players.length - shown.length;

  return (
    <div className="flex flex-1 flex-col items-center gap-1">
      {/* Names + records — above the block, bottom-aligned so the steps stay level */}
      <div className="text-center min-h-[3rem] flex flex-col items-center justify-end gap-1.5">
        {shown.map((player) => (
          <div key={player.id}>
            <p className="text-sm font-semibold text-zinc-100 leading-tight text-center">
              {player.displayName}
            </p>
            <p className="text-xs text-zinc-400">
              {player.wins}W – {player.losses}L
            </p>
          </div>
        ))}
        {hidden > 0 && <p className="text-xs text-zinc-500">+{hidden} more</p>}
      </div>

      {/* Podium block */}
      <div
        className={`${HEIGHTS[position]} w-full rounded-t-control bg-zinc-800 flex items-start justify-center pt-2`}
      >
        {/* An empty step (no one finished at this rank) stays blank */}
        {players.length > 0 && (
          <span className={`text-xs font-bold uppercase tracking-wider ${MEDAL_COLOR[position]}`}>
            {MEDAL_LABEL[position]}
          </span>
        )}
      </div>
    </div>
  );
}

export function Podium({ players, action }: PodiumProps) {
  const atRank = (rank: number) => players.filter((p) => p.rank === rank);

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-sm uppercase tracking-widest text-zinc-500">Podium</p>
        {action}
      </div>
      {/* Order: Silver (2nd) · Gold (1st) · Bronze (3rd) */}
      <div className="flex items-end gap-1">
        <PodiumSlot players={atRank(2)} position={2} />
        <PodiumSlot players={atRank(1)} position={1} />
        <PodiumSlot players={atRank(3)} position={3} />
      </div>
    </div>
  );
}
