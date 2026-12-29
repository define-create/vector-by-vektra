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
  app: "text-zinc-500 hover:text-zinc-300",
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
          <p className="text-sm text-zinc-400 leading-relaxed">{metric.body}</p>
        </BottomSheet>
      )}
    </>
  );
}
