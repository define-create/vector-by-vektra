"use client";

import { useId, type ReactNode } from "react";
import Sheet from "@/components/enter/match/Sheet";
import { focus } from "@/components/enter/match/ui";
import { CheckIcon } from "@/components/VectorIcons";
import type { Layout } from "@/lib/enter/device-prefs";

/** A rectangle of a layout's drawing; the colours are classes, so the palette reaches them. */
const box = (x: number, y: number, width: number, height: number, rx: number, className: string) => (
  <rect key={`${x},${y}`} x={x} y={y} width={width} height={height} rx={rx} className={className} />
);
const outline = "fill-none stroke-(--em-edge) stroke-2";
const ink = "fill-(--em-ink)";

/** One question under the summary line, and four name tiles. */
const stepsDrawing = (
  <>
    {box(40, 6, 80, 13, 6.5, outline)}
    {box(12, 28, 88, 10, 2, ink)}
    {[48, 74].flatMap((y) => [12, 84].map((x) => box(x, y, 64, 20, 4, `fill-(--em-fill) stroke-(--em-edge) stroke-2`)))}
  </>
);

/** The Match card with its two score boxes on top, and the panel of names below. */
const trayDrawing = (
  <>
    {box(12, 5, 136, 46, 8, outline)}
    {box(22, 14, 66, 8, 2, ink)}
    {box(22, 34, 66, 8, 2, ink)}
    {box(112, 11, 26, 14, 3, outline)}
    {box(112, 31, 26, 14, 3, outline)}
    {box(0, 58, 160, 42, 0, "fill-(--em-pill)")}
    {[64, 82].flatMap((y) => [10, 58, 106].map((x) => box(x, y, 44, 14, 3, outline)))}
  </>
);

/** The picker's cards, in order: a layout added later adds one entry here. */
export const LAYOUTS: readonly { value: Layout; name: string; line: string; drawing: ReactNode }[] = [
  { value: "steps", name: "Steps", line: "One question at a time", drawing: stepsDrawing },
  { value: "tray", name: "Tray", line: "The Match on top, names below", drawing: trayDrawing },
];

export const layoutName = (layout: Layout) => LAYOUTS.find((l) => l.value === layout)!.name;

function LayoutCard({
  name,
  line,
  drawing,
  chosen,
  onPick,
}: {
  name: string;
  line: string;
  drawing: ReactNode;
  chosen: boolean;
  onPick: () => void;
}) {
  const id = useId();
  return (
    <button
      type="button"
      aria-pressed={chosen}
      aria-labelledby={`${id}-name`}
      aria-describedby={`${id}-line`}
      onClick={onPick}
      className={`relative flex min-w-0 flex-col gap-1.5 rounded-[14px] border-2 ${chosen ? "border-(--em-act)" : "border-(--em-edge)"} bg-(--em-fill) px-[7px] pt-[7px] pb-[9px] text-left active:scale-[.97] transition-transform ${focus}`}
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
        {LAYOUTS.map((l) => (
          <LayoutCard
            key={l.value}
            name={l.name}
            line={l.line}
            drawing={l.drawing}
            chosen={l.value === layout}
            onPick={() => onPick(l.value)}
          />
        ))}
      </div>
      <p className="mt-0.5 text-[14px] text-(--em-sub)">Vector keeps your pick on this phone.</p>
    </Sheet>
  );
}
