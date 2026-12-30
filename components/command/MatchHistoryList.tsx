"use client";

import Link from "next/link";
import DisputedMark from "@/components/command/DisputedMark";
import { type LastMatch } from "@/lib/services/command";

interface Props {
  matches: LastMatch[];
  /** The Matches with an open Dispute. */
  disputedIds?: string[];
  /** Whether a filter is on: an empty list then says so (#120). */
  filtered?: boolean;
  /** Whether tapping a row opens its Match's page. The Demo has no Match pages, so its rows don't. */
  opensMatches?: boolean;
}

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
 * Tapping a row opens the Match's own page (#135), which has See the Matchup.
 */
export function MatchHistoryList({ matches, disputedIds = [], filtered = false, opensMatches = true }: Props) {
  return (
    <div>
      <p className="text-xs uppercase tracking-widest text-zinc-500 mb-2">Recent Matches</p>

      <div className="card p-0 divide-y divide-hairline">
        {matches.length === 0 ? (
          <p className="px-4 py-3 text-small text-meta">
            {filtered ? "No Matches in this filter. Change it to see more." : "Your Matches appear here once you record one."}
          </p>
        ) : (
          matches.map((m) => (
            <MatchRow key={m.id} href={opensMatches ? `/match/${m.id}?from=home` : null}>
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
                    <DisputedMark matchId={m.id} linked={false} />
                  </>
                )}
              </p>
            </MatchRow>
          ))
        )}
      </div>
    </div>
  );
}

/** A row of the list: a link to its Match's page, or plain where there's none. */
function MatchRow({ href, children }: { href: string | null; children: React.ReactNode }) {
  const className = "block px-4 py-2";
  return href ? <Link href={href} className={className}>{children}</Link> : <div className={className}>{children}</div>;
}
