"use client";

import { useState } from "react";

import { BottomSheet } from "@/components/BottomSheet";
import type { Tone } from "@/components/Button";
import type { MetricInfo } from "@/lib/explanations";

interface Props {
  metric: MetricInfo;
  /** "enter" colours the ⓘ with the Enter Match palette, inside its sheets. */
  tone?: Tone;
}

const BUTTON_TONE: Record<Tone, string> = {
  app: "text-meta hover:text-sub",
  enter: "text-(--em-sub) hover:text-(--em-ink)",
};

/**
 * Renders an ⓘ icon button that slides up a bottom sheet with a plain-English
 * explanation of the metric. Self-contained client island — no state leak upward.
 */
export function MetricInfoSheet({ metric, tone = "app" }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`About ${metric.label}`}
        className={`${BUTTON_TONE[tone]} transition-colors leading-none`}
      >
        ⓘ
      </button>

      {open && (
        <BottomSheet title={metric.label} label={`About ${metric.label}`} onClose={() => setOpen(false)}>
          {"body" in metric && <p className="text-sm text-zinc-400 leading-relaxed">{metric.body}</p>}
          {"note" in metric && metric.note && <p className="mt-2 text-caption text-meta">{metric.note}</p>}
          {"rows" in metric && (
            <div className="divide-y divide-hairline">
              {metric.rows.map((row) => (
                <div key={row.name} className="py-3">
                  <p className="text-body font-semibold text-ink">{row.name}</p>
                  <p className="mt-0.5 text-small text-sub">{row.body}</p>
                </div>
              ))}
            </div>
          )}
        </BottomSheet>
      )}
    </>
  );
}
