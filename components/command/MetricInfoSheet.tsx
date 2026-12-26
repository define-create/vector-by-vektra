"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import type { MetricInfo } from "@/lib/explanations";

interface Props {
  metric: MetricInfo;
  /** "enter" colours the ⓘ with the Enter Match palette, inside its sheets. */
  tone?: "app" | "enter";
}

const BUTTON_TONE = {
  app: "text-zinc-500 hover:text-zinc-300",
  enter: "text-(--em-sub) hover:text-(--em-ink)",
};

/**
 * Renders an ⓘ icon button that slides up a bottom sheet with a plain-English
 * explanation of the metric. Self-contained client island — no state leak upward.
 * The sheet opens on the page's body, above everything, so it also works from
 * inside Enter's own sheets (#105). Escape closes it, and only it.
 */
export function MetricInfoSheet({ metric, tone = "app" }: Props) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    // Caught before Enter's sheet hears it, so the sheet under this one stays.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open]);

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

      {open &&
        createPortal(
          <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-[80] bg-black/60"
        onClick={() => setOpen(false)}
        aria-hidden="true"
      />

      {/* Bottom sheet */}
      <div
        className="fixed bottom-0 left-0 right-0 z-[90] mx-auto max-w-xl bg-zinc-900 border-t border-zinc-700 rounded-t-2xl px-6 pt-5 pb-24 motion-safe:animate-[sheet-up_180ms_ease-out]"
        role="dialog"
        aria-modal="true"
        aria-label={`About ${metric.label}`}
      >
        {/* Drag handle */}
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-zinc-700" />

        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-zinc-100 uppercase tracking-widest">
            {metric.label}
          </h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close"
            className="text-zinc-500 hover:text-zinc-300 text-lg leading-none"
          >
            ✕
          </button>
        </div>

        <p className="text-sm text-zinc-400 leading-relaxed">{metric.body}</p>
      </div>
          </>,
          document.body,
        )}
    </>
  );
}
