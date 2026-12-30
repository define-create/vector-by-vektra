"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CloseButton, type Tone } from "@/components/Button";

/**
 * A sheet that slides up from the bottom of the screen, over a dimmed page.
 * It opens on the page's body, above everything, so it also works from inside
 * Enter's own sheets (#105). Escape, the backdrop and ✕ close it, and Escape
 * closes only it: the sheet under it stays. It takes the focus as it opens, so
 * screen readers hear its name, unless a field in it already has it, and gives
 * it back as it closes (#133).
 */
export function BottomSheet({ title, label = title, onClose, children }: {
  /** The heading, on the left in the Headline style. */
  title: string;
  /** The sheet's name for screen readers, when it isn't the heading. */
  label?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const sheet = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement;
    if (!sheet.current?.contains(before)) sheet.current?.focus();
    return () => {
      if (before instanceof HTMLElement && before.isConnected) before.focus();
    };
  }, []);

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
      <div className="fixed inset-0 z-[80] bg-black/55" onClick={onClose} aria-hidden="true" />
      <div
        ref={sheet}
        tabIndex={-1}
        className="fixed bottom-0 left-0 right-0 z-[90] mx-auto max-h-[90dvh] max-w-xl overflow-y-auto bg-card rounded-t-sheet px-6 pt-5 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] outline-none motion-safe:animate-[sheet-up_180ms_ease-out]"
        role="dialog"
        aria-modal="true"
        aria-label={label}
      >
        <SheetTop title={title} onClose={onClose} className="mb-3" />
        {children}
      </div>
    </>,
    document.body,
  );
}

const TOP_COLOURS: Record<Tone, { handle: string; title: string }> = {
  app: { handle: "bg-zinc-700", title: "text-ink" },
  enter: { handle: "bg-(--em-sub) opacity-40", title: "" },
};

/**
 * The top of a sheet: the grab handle, then the title on the left in the Headline style and the
 * round close button on the right. Enter Match's sheet has the same top, in its own colours.
 */
export function SheetTop({ title, beside, closeLabel = "Close", tone = "app", onClose, className }: {
  title: string;
  /** Beside the title: an ⓘ that explains it. */
  beside?: ReactNode;
  /** The close button's name for screen readers, or null for none, when one of the sheet's own buttons closes it. */
  closeLabel?: string | null;
  tone?: Tone;
  onClose: () => void;
  /** The sheet's spacing below it. */
  className?: string;
}) {
  const colours = TOP_COLOURS[tone];
  return (
    <div className={className}>
      <div className={`mx-auto mb-4 h-1 w-10 rounded-full ${colours.handle}`} />
      <div className="flex min-h-8 items-center justify-between gap-3">
        <span className="flex items-center gap-2">
          <h2 className={`text-headline ${colours.title}`.trim()}>{title}</h2>
          {beside}
        </span>
        {closeLabel && <CloseButton onClick={onClose} label={closeLabel} tone={tone} />}
      </div>
    </div>
  );
}
