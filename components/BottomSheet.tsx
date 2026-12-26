"use client";

import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * A sheet that slides up from the bottom of the screen, over a dimmed page.
 * It opens on the page's body, above everything, so it also works from inside
 * Enter's own sheets (#105). Escape, the backdrop and ✕ close it, and Escape
 * closes only it: the sheet under it stays.
 */
export function BottomSheet({ title, label = title, onClose, children }: {
  /** The heading, small and upper-case. */
  title: string;
  /** The sheet's name for screen readers, when it isn't the heading. */
  label?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    // Caught before Enter's sheet hears it, so the sheet under this one stays.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  return createPortal(
    <>
      <div className="fixed inset-0 z-[80] bg-black/60" onClick={onClose} aria-hidden="true" />
      <div
        className="fixed bottom-0 left-0 right-0 z-[90] mx-auto max-w-xl bg-zinc-900 border-t border-zinc-700 rounded-t-2xl px-6 pt-5 pb-24 motion-safe:animate-[sheet-up_180ms_ease-out]"
        role="dialog"
        aria-modal="true"
        aria-label={label}
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-zinc-700" />
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-zinc-100 uppercase tracking-widest">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="text-zinc-500 hover:text-zinc-300 text-lg leading-none">
            ✕
          </button>
        </div>
        {children}
      </div>
    </>,
    document.body,
  );
}
