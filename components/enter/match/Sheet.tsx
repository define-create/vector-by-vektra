"use client";

import { useEffect, type ReactNode } from "react";
import { MetricInfoSheet } from "@/components/command/MetricInfoSheet";
import type { MetricInfo } from "@/lib/explanations";

/**
 * A bottom sheet in the Enter Match palette, placed like the app's other sheets
 * (components/nav/FeedbackSheet.tsx). Rendered only while open; Escape and the
 * backdrop close it. Pass a null closeLabel when one of its buttons already
 * does what Close would. An info explains the title with an ⓘ beside it (#105).
 */
export default function Sheet({
  title,
  closeLabel = "Close",
  info,
  onClose,
  children,
}: {
  title: string;
  info?: MetricInfo;
  closeLabel?: string | null;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <>
      <div className="fixed inset-0 z-[60] bg-black/70" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="fixed bottom-0 left-1/2 z-[70] grid max-h-[88dvh] w-full max-w-lg -translate-x-1/2 content-start gap-2.5 overflow-y-auto rounded-t-3xl border-t-2 border-(--em-line) bg-(--em-sheet) px-3.5 pt-4 text-(--em-ink) motion-safe:animate-[sheet-up_180ms_ease-out]"
        style={{ paddingBottom: "calc(1.5rem + env(safe-area-inset-bottom, 0px))" }}
      >
        <div className="flex items-center justify-between text-[19px]">
          <span className="flex items-center gap-2">
            <b>{title}</b>
            {info && <MetricInfoSheet metric={info} tone="enter" />}
          </span>
          {closeLabel && (
            <button type="button" onClick={onClose} className="py-1.5 font-bold text-(--em-act-text)">
              {closeLabel}
            </button>
          )}
        </div>
        {children}
      </div>
    </>
  );
}
