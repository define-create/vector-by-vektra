"use client";

import { useState, useEffect } from "react";
import RatingChart from "@/components/trajectory/RatingChart";
import { ExampleTag } from "@/components/command/ExampleTag";
import { DemoTag } from "@/components/demo/DemoTag";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type Horizon = "10games" | "7days" | "30days";

export interface TrajectoryData {
  ratingSeries: { matchDate: string; rating: number }[];
  winRate: number | null;
  record: { wins: number; losses: number };
  pointDifferential: number;
}

const HORIZONS: { value: Horizon; label: string }[] = [
  { value: "10games", label: "10 Games" },
  { value: "7days", label: "7 Days" },
  { value: "30days", label: "1 Month" },
];

// ---------------------------------------------------------------------------
// Sub-component
// ---------------------------------------------------------------------------

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="card flex flex-col items-center gap-1">
      <span className="text-sm text-zinc-500">{label}</span>
      <span className="text-xl font-bold tabular-nums text-zinc-100">{value}</span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// TrajectorySection — reusable client component
// ---------------------------------------------------------------------------

export function TrajectorySection({
  previewOverride,
  demo,
}: {
  /** Labelled example numbers for a new Player (#72), the same for every time range. */
  previewOverride?: TrajectoryData;
  /** The public demo's numbers for every time range (#75): nothing is fetched. */
  demo?: Record<Horizon, TrajectoryData>;
} = {}) {
  const [horizon, setHorizon] = useState<Horizon>("10games");
  const [fetched, setFetched] = useState<TrajectoryData | null>(null);
  // The last time range fetched, or tried. Any other is still loading.
  const [loadedHorizon, setLoadedHorizon] = useState<Horizon | null>(null);
  const given = demo?.[horizon] ?? previewOverride;
  const loading = !given && loadedHorizon !== horizon;

  useEffect(() => {
    if (previewOverride || demo) return;
    let cancelled = false;
    fetch(`/api/trajectory?horizon=${horizon}`)
      .then((r) => r.json())
      .then((d: TrajectoryData) => {
        if (!cancelled) setFetched(d);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadedHorizon(horizon);
      });
    return () => {
      cancelled = true;
    };
  }, [horizon, previewOverride, demo]);

  const data = given ?? fetched;

  function pct(value: number | null): string {
    if (value === null) return "—";
    return `${(value * 100).toFixed(0)}%`;
  }

  function sign(n: number): string {
    return n >= 0 ? `+${n}` : `${n}`;
  }

  return (
    <div className="flex flex-col p-5 gap-5">
      {/* Header */}
      <div>
        <div className="flex items-center gap-3">
          <h1 className="text-3xl font-bold text-zinc-50">Match Statistics</h1>
          {demo ? <DemoTag /> : previewOverride && <ExampleTag />}
        </div>
        <p className="text-sm text-zinc-500 mt-0.5">Select a time range to see how your results have changed across recent matches.</p>
      </div>

      {/* Segmented control */}
      <div className="flex rounded-control bg-zinc-800 p-1 gap-1">
        {HORIZONS.map((h) => (
          <button
            key={h.value}
            type="button"
            onClick={() => setHorizon(h.value)}
            aria-pressed={horizon === h.value}
            className={[
              "flex-1 rounded-control py-2 text-base font-medium transition-colors",
              horizon === h.value
                ? "bg-zinc-200 text-zinc-900"
                : "text-zinc-400 hover:text-zinc-200",
            ].join(" ")}
          >
            {h.label}
          </button>
        ))}
      </div>

      {/* Chart */}
      <div className="card px-2">
        {loading ? (
          // A grey shape stands in for the chart while it loads (#120).
          <div role="status" aria-label="Loading your Ratings" aria-busy="true" className="h-48 rounded-control bg-raised motion-safe:animate-pulse" />
        ) : (
          <RatingChart ratingSeries={data?.ratingSeries ?? []} />
        )}
      </div>

      {/* Under-chart stats */}
      {!loading && data && (
        <div className="grid grid-cols-3 gap-3">
          <StatCard
            label="Win %"
            value={pct(data.winRate)}
          />
          <StatCard
            label="Record"
            value={`${data.record.wins}–${data.record.losses}`}
          />
          <StatCard
            label="Pt Diff"
            value={sign(data.pointDifferential)}
          />
        </div>
      )}
    </div>
  );
}
