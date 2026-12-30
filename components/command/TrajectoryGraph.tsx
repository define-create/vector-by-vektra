"use client";

interface Point {
  x: number;
  y: number;
}

function smoothPath(pts: Point[]): string {
  if (pts.length < 2) return "";
  const t = 0.4;
  let d = `M ${pts[0]!.x} ${pts[0]!.y}`;
  for (let i = 1; i < pts.length; i++) {
    const p0 = pts[i - 2] ?? pts[i - 1]!;
    const p1 = pts[i - 1]!;
    const p2 = pts[i]!;
    const p3 = pts[i + 1] ?? pts[i]!;
    const cp1x = p1.x + (p2.x - p0.x) * t / 3;
    const cp1y = p1.y + (p2.y - p0.y) * t / 3;
    const cp2x = p2.x - (p3.x - p1.x) * t / 3;
    const cp2y = p2.y - (p3.y - p1.y) * t / 3;
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)} ${cp2x.toFixed(2)} ${cp2y.toFixed(2)} ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

interface Props {
  /** The Player's Rating after each Match, oldest first, and whether they won it. */
  history: { rating: number; outcome: "win" | "loss" }[];
}

const HEIGHT = 76;
/** The line runs between these heights, so the largest dot clears the top and the foot. */
const TOP = 10;
const BOTTOM = 62;

/**
 * The Trajectory on Home: the Rating over the last 15 Matches as a grey line with a dot on each
 * Match, green for a win and red for a loss, the newest larger. The line stretches to any width;
 * the dots are drawn over it so they stay round.
 */
export function TrajectoryGraph({ history }: Props) {
  const slice = history.slice(-15);
  if (slice.length < 2) return null;

  const ratings = slice.map((h) => h.rating);
  const min = Math.min(...ratings);
  const range = Math.max(...ratings) - min;
  // x is a percentage of the width, y a height in pixels.
  const pts: Point[] = slice.map((h, i) => ({
    x: (i / (slice.length - 1)) * 100,
    y: range === 0 ? (TOP + BOTTOM) / 2 : BOTTOM - ((h.rating - min) / range) * (BOTTOM - TOP),
  }));

  const first = ratings[0]!;
  const last = ratings[ratings.length - 1]!;
  const trend = last > first ? "rising" : last < first ? "falling" : "level";

  return (
    <div role="img" aria-label={`Rating over time: ${trend}`} className="relative" style={{ height: HEIGHT }}>
      <svg
        viewBox={`0 0 100 ${HEIGHT}`}
        preserveAspectRatio="none"
        aria-hidden="true"
        className="absolute inset-0 block h-full w-full overflow-visible"
      >
        <path
          d={smoothPath(pts)}
          fill="none"
          stroke="var(--color-zinc-500)"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {slice.map((h, i) => {
        const newest = i === slice.length - 1;
        return (
          <span
            key={i}
            aria-hidden="true"
            className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full ${newest ? "size-3" : "size-2"} ${h.outcome === "win" ? "bg-win" : "bg-loss"}`}
            style={{ left: `${pts[i]!.x}%`, top: pts[i]!.y }}
          />
        );
      })}
    </div>
  );
}
