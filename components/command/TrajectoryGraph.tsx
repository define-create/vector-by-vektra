"use client";

import { useId } from "react";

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
  /** The Player's Rating after each Match, oldest first. */
  history: { rating: number }[];
}

const WIDTH = 350;
const HEIGHT = 76;
/** The line runs between these heights: clear of the top, and of the foot, where the fill fades out. */
const TOP = 8;
const BOTTOM = 60;

/**
 * The Trajectory on Home (#139): the Rating over the last 15 Matches as an emerald-400 line over
 * an emerald-500 fill that fades to nothing, drawn across the foot of the Rating card edge to edge.
 */
export function TrajectoryGraph({ history }: Props) {
  const fade = useId();
  const slice = history.slice(-15);
  if (slice.length < 2) return null;

  const ratings = slice.map((h) => h.rating);
  const min = Math.min(...ratings);
  const range = Math.max(...ratings) - min;
  const pts: Point[] = slice.map((h, i) => ({
    x: (i / (slice.length - 1)) * WIDTH,
    y: range === 0 ? (TOP + BOTTOM) / 2 : BOTTOM - ((h.rating - min) / range) * (BOTTOM - TOP),
  }));

  const line = smoothPath(pts);
  const first = ratings[0]!;
  const last = ratings[ratings.length - 1]!;
  const trend = last > first ? "rising" : last < first ? "falling" : "level";

  return (
    <svg
      role="img"
      aria-label={`Rating over time: ${trend}`}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="none"
      width="100%"
      height={HEIGHT}
      className="block"
    >
      <defs>
        <linearGradient id={fade} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-emerald-500)" stopOpacity="0.28" />
          <stop offset="1" stopColor="var(--color-emerald-500)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L ${WIDTH} ${HEIGHT} L 0 ${HEIGHT} Z`} fill={`url(#${fade})`} />
      <path
        d={line}
        fill="none"
        stroke="var(--color-emerald-400)"
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
