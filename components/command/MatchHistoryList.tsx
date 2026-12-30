"use client";

import { useRef } from "react";
import { useRouter } from "next/navigation";
import DisputedMark from "@/components/command/DisputedMark";
import { type LastMatch } from "@/lib/services/command";

interface Props {
  matches: LastMatch[];
  myPlayerId: string | null;
  /** The Matches with an open Dispute. */
  disputedIds?: string[];
  /** Whether a filter is on: an empty list then says so (#120). */
  filtered?: boolean;
}

const LONG_PRESS_MS = 500;

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function signedInt(n: number): string {
  const r = Math.round(n);
  return r >= 0 ? `+${r}` : `${r}`;
}

/**
 * Compact scrollable list of recent matches — two-row layout per entry.
 * Row 1: date · WIN/LOSS (fixed width) · Rating Δ (flex) · score
 * Row 2: "with Partner · vs. Opp1 & Opp2" — wraps naturally, no truncation.
 *
 * Long-press on a row navigates to /matchups with all 4 player IDs pre-populated.
 */
export function MatchHistoryList({ matches, myPlayerId, disputedIds = [], filtered = false }: Props) {
  const router = useRouter();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function startLongPress(match: LastMatch) {
    if (!myPlayerId || !match.partnerId || match.opponentIds.length < 2) return;
    timerRef.current = setTimeout(() => {
      const params = new URLSearchParams({
        player2: match.partnerId,
        player3: match.opponentIds[0]!,
        player4: match.opponentIds[1]!,
      });
      router.push(`/stats?${params.toString()}`);
    }, LONG_PRESS_MS);
  }

  function cancelLongPress() {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  return (
    <div>
      <p className="text-xs uppercase tracking-widest text-zinc-500 mb-2">Recent Matches</p>

      <div className="card p-0 divide-y divide-hairline">
        {matches.length === 0 ? (
          <p className="px-4 py-3 text-small text-meta">
            {filtered ? "No Matches in this filter. Change it to see more." : "Your Matches appear here once you record one."}
          </p>
        ) : (
          matches.map((m, i) => (
            <div
              key={i}
              className="px-4 py-2 select-none"
              onTouchStart={() => startLongPress(m)}
              onTouchEnd={cancelLongPress}
              onTouchMove={cancelLongPress}
              onContextMenu={(e) => {
                e.preventDefault();
                startLongPress(m);
                // Immediately fire for desktop right-click (no delay needed)
                cancelLongPress();
                if (!myPlayerId || !m.partnerId || m.opponentIds.length < 2) return;
                const params = new URLSearchParams({
                  player2: m.partnerId,
                  player3: m.opponentIds[0]!,
                  player4: m.opponentIds[1]!,
                });
                router.push(`/stats?${params.toString()}`);
              }}
            >
              {/* Row 1: date · WIN/LOSS (fixed width) · Rating Δ (flex) · score */}
              <div className="flex items-center gap-2">
                <span className="text-sm text-zinc-500 shrink-0">{formatDate(m.matchDate)}</span>
                <span
                  className={`text-sm font-semibold w-12 shrink-0 ${
                    m.outcome === "win" ? "text-emerald-400" : "text-rose-400"
                  }`}
                >
                  {m.outcome === "win" ? "WIN" : "LOSS"}
                </span>
                {m.ratingDelta != null ? (
                  <span className="text-sm text-zinc-500 tabular-nums flex-1">
                    Rating Δ {signedInt(m.ratingDelta)}
                  </span>
                ) : (
                  <span className="flex-1" />
                )}
                <span className="text-sm text-zinc-500 shrink-0">{m.score}</span>
              </div>

              {/* Row 2: partner + opponents */}
              <p className="text-sm text-zinc-400 mt-0.5">
                with {m.partnerName} · vs. {m.opponentNames.join(" & ")}
                {disputedIds.includes(m.id) && (
                  <>
                    {" "}
                    <DisputedMark matchId={m.id} />
                  </>
                )}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
