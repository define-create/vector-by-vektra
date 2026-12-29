"use client";

import { useEffect, type ReactNode } from "react";
import { CloseButton } from "@/components/Button";
import { MetricInfoSheet } from "@/components/command/MetricInfoSheet";
import type { MetricInfo } from "@/lib/explanations";

/**
 * The app's sheet (components/BottomSheet.tsx) in the Enter Match palette: a
 * handle, the title on the left and a round close button (#117). It isn't moved
 * onto the page's body, so the palette reaches it. Rendered only while open; Escape and the
 * backdrop close it. Its round close button is named Close, or closeLabel
 * ("Cancel"); pass a null closeLabel when one of its buttons already does what
 * Close would. An info explains the title with an ⓘ beside it (#105).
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
      <div className="fixed inset-0 z-[60] bg-black/55" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="fixed bottom-0 left-1/2 z-[70] grid max-h-[88dvh] w-full max-w-lg -translate-x-1/2 content-start gap-2.5 overflow-y-auto rounded-t-sheet border-t-2 border-(--em-line) bg-(--em-sheet) px-3.5 pt-4 text-(--em-ink) motion-safe:animate-[sheet-up_180ms_ease-out]"
        style={{ paddingBottom: "calc(1.5rem + env(safe-area-inset-bottom, 0px))" }}
      >
        <div className="mx-auto h-1 w-10 rounded-full bg-(--em-sub) opacity-40" />
        <div className="flex min-h-8 items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <h2 className="text-headline">{title}</h2>
            {info && <MetricInfoSheet metric={info} tone="enter" />}
          </span>
          {closeLabel && (
            <CloseButton onClick={onClose} label={closeLabel} colours="bg-(--em-soft) text-(--em-ink) ring-1 ring-(--em-line)" />
          )}
        </div>
        {children}
      </div>
    </>
  );
}
