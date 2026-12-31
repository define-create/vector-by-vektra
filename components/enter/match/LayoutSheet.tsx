"use client";

import { useId, type ReactNode } from "react";
import Sheet from "@/components/enter/match/Sheet";
import { filled, focus } from "@/components/enter/match/ui";
import { CheckIcon } from "@/components/VectorIcons";
import { LAYOUT_VALUES, type Layout } from "@/lib/enter/device-prefs";

/** A rectangle of a layout's drawing; the colours are classes, so the palette reaches them. */
const rect = (x: number, y: number, width: number, height: number, rx: number, className: string) => (
  <rect key={`${x},${y}`} x={x} y={y} width={width} height={height} rx={rx} className={className} />
);
const outline = "fill-none stroke-(--em-edge) stroke-2";
const ink = "fill-(--em-ink)";

/** One question under the summary line, and four name tiles. */
const stepsDrawing = (
  <>
    {rect(40, 6, 80, 13, 6.5, outline)}
    {rect(12, 28, 88, 10, 2, ink)}
    {[48, 74].flatMap((y) => [12, 84].map((x) => rect(x, y, 64, 20, 4, "fill-(--em-fill) stroke-(--em-edge) stroke-2")))}
  </>
);

/** The Match card with its two score boxes on top, and the panel of names below. */
const trayDrawing = (
  <>
    {rect(12, 5, 136, 46, 8, outline)}
    {rect(22, 14, 66, 8, 2, ink)}
    {rect(22, 34, 66, 8, 2, ink)}
    {rect(112, 11, 26, 14, 3, outline)}
    {rect(112, 31, 26, 14, 3, outline)}
    {rect(0, 58, 160, 42, 0, "fill-(--em-pill)")}
    {[64, 82].flatMap((y) => [10, 58, 106].map((x) => rect(x, y, 44, 14, 3, outline)))}
  </>
);

/** The court from above: the kitchens and the net across the middle, three names and the glowing spot. */
const courtLine = "stroke-(--em-court-line) stroke-[1.5]";
const courtDrawing = (
  <>
    {rect(38, 3, 84, 94, 6, `fill-(--em-court) ${courtLine}`)}
    {rect(38.75, 36, 82.5, 12, 0, "fill-(--em-kitchen)")}
    {rect(38.75, 52, 82.5, 12, 0, "fill-(--em-kitchen)")}
    <line x1={38} y1={50} x2={122} y2={50} className="stroke-(--em-court-line) stroke-[2.5] [stroke-dasharray:3_2]" />
    <line x1={80} y1={3} x2={80} y2={36} className={courtLine} />
    <line x1={80} y1={64} x2={80} y2={97} className={courtLine} />
    {rect(45, 15, 28, 8, 4, ink)}
    {rect(87, 15, 28, 8, 4, ink)}
    {rect(45, 77, 28, 8, 4, ink)}
    {rect(87, 77, 28, 8, 4, "fill-none stroke-(--em-act-text) stroke-2 [stroke-dasharray:3_2]")}
  </>
);

/** The court from your baseline: in perspective, the net standing up with the score on it, the far names smaller. */
const baselineDrawing = (
  <>
    <polygon points="54,6 106,6 154,97 6,97" className={`fill-(--em-court) ${courtLine} [stroke-linejoin:round]`} />
    <polygon points="40,34 120,34 134,62 26,62" className="fill-(--em-kitchen)" />
    <line x1={80} y1={6} x2={80} y2={34} className="stroke-(--em-court-line) stroke-[1.2]" />
    <line x1={80} y1={62} x2={80} y2={97} className={courtLine} />
    {Array.from({ length: 15 }, (_, i) => 38 + i * 6).map((x) => (
      <line key={x} x1={x} y1={38} x2={x} y2={47} className="stroke-(--em-court-line) stroke-[0.8] opacity-70" />
    ))}
    <line x1={33} y1={38} x2={127} y2={38} className="stroke-(--em-court-line) stroke-[2.5]" />
    {rect(70, 31, 20, 22, 3, `fill-(--em-bg) ${courtLine}`)}
    {rect(60, 17, 16, 6, 3, ink)}
    {rect(84, 17, 16, 6, 3, ink)}
    {rect(26, 74, 40, 11, 5.5, ink)}
    {rect(94, 74, 40, 11, 5.5, "fill-none stroke-(--em-act-text) stroke-2 [stroke-dasharray:3_2]")}
  </>
);

/** Courts lying across the phone, one above the other: the net down each middle, names, and the glowing spot. */
const courtsCourt = (y: number, glowing: boolean) => (
  <g key={y}>
    {rect(14, y, 132, 40, 5, `fill-(--em-court) ${courtLine}`)}
    {rect(68, y + 0.75, 10, 38.5, 0, "fill-(--em-kitchen)")}
    {rect(82, y + 0.75, 10, 38.5, 0, "fill-(--em-kitchen)")}
    <line x1={80} y1={y} x2={80} y2={y + 40} className="stroke-(--em-court-line) stroke-[2.5] [stroke-dasharray:3_2]" />
    <line x1={14} y1={y + 20} x2={68} y2={y + 20} className={courtLine} />
    <line x1={92} y1={y + 20} x2={146} y2={y + 20} className={courtLine} />
    {rect(29, y + 7, 24, 6, 3, ink)}
    {rect(29, y + 27, 24, 6, 3, ink)}
    {rect(107, y + 7, 24, 6, 3, ink)}
    {rect(107, y + 27, 24, 6, 3, glowing ? "fill-none stroke-(--em-act-text) stroke-2 [stroke-dasharray:3_2]" : ink)}
  </g>
);
const courtsDrawing = (
  <>
    {courtsCourt(6, false)}
    {courtsCourt(54, true)}
  </>
);

interface LayoutCardEntry {
  name: string;
  line: string;
  drawing: ReactNode;
}

/** Each layout's card: a layout added to LAYOUT_VALUES needs its card here, or the build fails. */
const CARDS: Record<Layout, LayoutCardEntry> = {
  steps: { name: "Steps", line: "One question at a time", drawing: stepsDrawing },
  tray: { name: "Tray", line: "The Match on top, names below", drawing: trayDrawing },
  court: { name: "Court", line: "The Match on a court, from above", drawing: courtDrawing },
  baseline: { name: "Baseline", line: "The court as you see it from your baseline", drawing: baselineDrawing },
  courts: { name: "Courts", line: "All your Event's courts at once", drawing: courtsDrawing },
};

export const layoutName = (layout: Layout) => CARDS[layout].name;

function LayoutCard({ card: { name, line, drawing }, chosen, onPick }: { card: LayoutCardEntry; chosen: boolean; onPick: () => void }) {
  const id = useId();
  return (
    <button
      type="button"
      aria-pressed={chosen}
      aria-labelledby={`${id}-name`}
      aria-describedby={`${id}-line`}
      onClick={onPick}
      className={`relative flex min-w-0 flex-col gap-1.5 rounded-[14px] border-2 ${chosen ? "border-(--em-act) bg-(--em-fill)" : filled} px-[7px] pt-[7px] pb-[9px] text-left active:scale-[.97] transition-transform ${focus}`}
    >
      <span className="block rounded-[9px] bg-(--em-bg) p-1">
        <svg viewBox="0 0 160 100" width="100%" height="78" aria-hidden="true" className="block">
          {drawing}
        </svg>
      </span>
      <span id={`${id}-name`} className="block px-[3px] text-[17px] font-extrabold">
        {name}
      </span>
      <span id={`${id}-line`} className="-mt-1 block px-[3px] text-[13px] leading-[1.25] text-(--em-sub)">
        {line}
      </span>
      {chosen && (
        <span
          data-check
          aria-hidden="true"
          className="absolute top-1.5 right-1.5 grid h-6 w-6 place-items-center rounded-full bg-(--em-act) text-(--em-act-ink)"
        >
          <CheckIcon size={16} />
        </span>
      )}
    </button>
  );
}

/**
 * The layout picker (#147), from the top line's Layout button: a card for each layout, two a row.
 * Picking one switches to it, keeping what's filled in, and closes the sheet.
 */
export default function LayoutSheet({
  layout,
  onPick,
  onClose,
}: {
  layout: Layout;
  onPick: (layout: Layout) => void;
  onClose: () => void;
}) {
  return (
    <Sheet title="Layout" onClose={onClose}>
      <div className="grid grid-cols-2 gap-2.5">
        {LAYOUT_VALUES.map((value) => (
          <LayoutCard key={value} card={CARDS[value]} chosen={value === layout} onPick={() => onPick(value)} />
        ))}
      </div>
      <p className="mt-0.5 text-[14px] text-(--em-sub)">Vector keeps your pick on this phone.</p>
    </Sheet>
  );
}
