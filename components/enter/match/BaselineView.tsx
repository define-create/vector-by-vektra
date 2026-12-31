"use client";

import { useId } from "react";
import type { Team } from "@/lib/enter/draft";
import { CourtSpot, ResultBelow, courtState, scoreLabel, teamOf, type CourtDrawingProps } from "./court-parts";
import { focus } from "./ui";

/**
 * The court in perspective, as the mockup draws it: a viewer behind your baseline, depth z in feet
 * from 0 (your baseline) to 44 (theirs), the kitchen lines at 15 and 29 and the net at 22. It's
 * drawn 358 wide, the width inside a phone's padding, and stretches across the court's width.
 */
const VW = 358;
const EYE = 70;
/** How much smaller things are at depth z than at your baseline. */
const scaleAt = (z: number) => EYE / (EYE + z);
const HALF = (VW - 16) / 2;
const NET_H = 22;

function geometry(H: number) {
  const top = 14;
  const bottom = H - 8;
  const y = (z: number) => bottom - ((bottom - top) * (1 - scaleAt(z))) / (1 - scaleAt(44));
  const x = (z: number, u: number) => VW / 2 + u * 2 * HALF * scaleAt(z);
  const pt = (z: number, u: number) => `${x(z, u).toFixed(1)},${y(z).toFixed(1)}`;
  const quad = (z0: number, z1: number) => [pt(z0, -0.5), pt(z0, 0.5), pt(z1, 0.5), pt(z1, -0.5)].join(" ");
  return { x, y, quad };
}

/**
 * The spots: theirs across the net (2 and 3), yours near (0 and 1), each a quarter of the court in
 * from a sideline. Their depths leave room for the score box between them, clear of their tap targets.
 */
const FAR_Z = 38;
const NEAR_Z = 6.5;
const SPOTS = [
  { slot: 2, z: FAR_Z, u: -0.25, size: "far" },
  { slot: 3, z: FAR_Z, u: 0.25, size: "far" },
  { slot: 0, z: NEAR_Z, u: -0.25, size: "near" },
  { slot: 1, z: NEAR_Z, u: 0.25, size: "near" },
] as const;

/** 290px while names go in, 182px for the score in one tap so it fits under the court, 250px for the score box. */
const HEIGHTS = {
  names: { px: 290, className: "h-[290px]" },
  score: { px: 182, className: "h-[182px]" },
  scored: { px: 250, className: "h-[250px]" },
} as const;

const pct = (v: number) => `${((v / VW) * 100).toFixed(2)}%`;

/**
 * The Baseline layout (#152): the court as you see it standing at your baseline, the net standing
 * up. It works as Court does: the glowing spot, tapping a name to clear it, the score in one tap,
 * the result line under the court. The names nearest you are 20px and the far ones 16px, each cut
 * short to its half of the court. Once the four are in, the court is shorter (290px to 182px), so
 * the score in one tap fits under it. Once the score is in, it hangs on the net in a box with a row
 * for each Team, theirs first: its W or L and its points; the court is 250px then, to fit the box.
 */
export default function BaselineView({ draft, filling, onSpot, onClearSlot, onChangeScore, children }: CourtDrawingProps) {
  const { fourIn, scored, won } = courtState(draft);
  const height = HEIGHTS[scored ? "scored" : fourIn ? "score" : "names"];
  const H = height.px;
  const { x, y, quad } = geometry(H);
  /** The net's mesh pattern, its id safe inside url(#…). */
  const mesh = `mesh${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const netY = y(22);
  const netL = x(22, -0.5) - 10;
  const netR = x(22, 0.5) + 10;
  const line = (z0: number, u0: number, z1: number, u1: number) => (
    <line x1={x(z0, u0)} y1={y(z0)} x2={x(z1, u1)} y2={y(z1)} className="stroke-(--em-court-line) stroke-2" vectorEffect="non-scaling-stroke" />
  );

  const row = (team: Team) => {
    const result = won(team);
    return (
      <span className="flex h-[52px] items-center justify-center gap-2.5">
        {result !== null && (
          <span
            className={`grid h-10 w-10 flex-none place-items-center rounded-full text-[20px] font-extrabold ${
              result ? "bg-(--em-won) text-(--em-won-ink)" : "bg-(--em-lost) text-(--em-lost-ink)"
            }`}
          >
            {result ? "W" : "L"}
          </span>
        )}
        <span className={`min-w-[54px] text-right text-[44px] leading-none font-extrabold ${result ? "text-(--em-act-text)" : "text-(--em-sub)"}`}>
          {draft.scores[team]}
        </span>
      </span>
    );
  };

  return (
    <>
      <div
        data-testid="baseline"
        className={`relative flex-none overflow-hidden rounded-2xl bg-(--em-fill) ${height.className}`}
      >
        <svg aria-hidden="true" width="100%" height={H} viewBox={`0 0 ${VW} ${H}`} preserveAspectRatio="none" className="absolute inset-0">
          <defs>
            <pattern id={mesh} width="5" height="5" patternUnits="userSpaceOnUse">
              <path d="M0 0L5 5M5 0L0 5" className="stroke-(--em-court-line)" strokeWidth="0.7" opacity="0.5" />
            </pattern>
          </defs>
          <polygon points={quad(0, 44)} className="fill-(--em-court)" />
          <polygon points={quad(15, 29)} className="fill-(--em-kitchen)" />
          {line(15, -0.5, 15, 0.5)}
          {line(29, -0.5, 29, 0.5)}
          {line(0, 0, 15, 0)}
          {line(29, 0, 44, 0)}
          <polygon
            points={quad(0, 44)}
            className="fill-none stroke-(--em-court-line) stroke-[2.5] [stroke-linejoin:round]"
            vectorEffect="non-scaling-stroke"
          />
          <rect x={netL} y={netY - NET_H} width={netR - netL} height={NET_H} fill={`url(#${mesh})`} />
          <line x1={netL} y1={netY - NET_H} x2={netR} y2={netY - NET_H} className="stroke-(--em-court-line) stroke-3" vectorEffect="non-scaling-stroke" />
          <rect x={netL - 4} y={netY - NET_H - 4} width="4" height={NET_H + 6} rx="1" className="fill-(--em-court-line)" />
          <rect x={netR} y={netY - NET_H - 4} width="4" height={NET_H + 6} rx="1" className="fill-(--em-court-line)" />
        </svg>
        {SPOTS.map(({ slot, z, u, size }) => {
          /** Each spot has its half of the court at its depth, so a long name is cut short there. */
          const room = HALF * scaleAt(z);
          const named = draft.slots[slot] !== null;
          return (
            <div
              key={slot}
              data-testid={`court-spot-${slot}`}
              className={`absolute flex -translate-y-1/2 justify-center ${named ? "px-1" : ""}`}
              style={{ left: pct(x(z, u) - room / 2), width: pct(room), top: y(z) }}
            >
              <CourtSpot
                draft={draft}
                slot={slot}
                filling={filling}
                faded={won(teamOf(slot)) === false}
                size={size}
                onSpot={onSpot}
                onClearSlot={onClearSlot}
              />
            </div>
          );
        })}
        {scored && (
          <button
            type="button"
            aria-label={scoreLabel(draft)}
            onClick={onChangeScore}
            style={{ top: (y(FAR_Z) + y(NEAR_Z)) / 2 }}
            className={`absolute left-1/2 flex h-[110px] w-[123px] -translate-x-1/2 -translate-y-1/2 flex-col justify-center rounded-[14px] border-2 border-(--em-court-line) bg-(--em-bg) ${focus}`}
          >
            {row(1)}
            <span aria-hidden="true" className="mx-3 h-0.5 bg-(--em-edge)" />
            {row(0)}
          </button>
        )}
      </div>
      {scored && <ResultBelow draft={draft} />}
      {children}
    </>
  );
}
