"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CheckIcon } from "@/components/VectorIcons";

/** How long a toast stays: long enough to read two or three words. */
const SHOWN_FOR_MS = 2500;

/**
 * How long its spot is empty before the words go in. Screen readers read words that arrive in a
 * spot already there, so the words come a moment after it, and again each time it's shown.
 */
const WORDS_AFTER_MS = 100;

/**
 * Where the toast goes: into the open sheet, if there is one, because screen readers hear nothing
 * outside it while it's open; otherwise onto the page itself, clear of any moving parent.
 */
function topLayer(): Element {
  const sheets = document.querySelectorAll('[aria-modal="true"]');
  return sheets[sheets.length - 1] ?? document.body;
}

/**
 * The toast (docs/design.md), for small confirmations such as "Link copied": a 40px zinc-100 pill
 * with zinc-900 words and a check, above the tab bar and any sheet. It goes away by itself, and
 * screen readers announce it, each time it's shown.
 *
 *   const { toast, show } = useToast();
 *   … show("Link copied") … {toast}
 */
export function useToast() {
  const [layer, setLayer] = useState<Element | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const show = useCallback((words: string) => {
    timers.current.forEach(clearTimeout);
    setLayer(topLayer());
    setMessage(null);
    timers.current = [
      setTimeout(() => setMessage(words), WORDS_AFTER_MS),
      setTimeout(() => setMessage(null), WORDS_AFTER_MS + SHOWN_FOR_MS),
    ];
  }, []);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const spot = (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(6rem+env(safe-area-inset-bottom,0px))] z-[100] flex justify-center px-5"
    >
      {message && (
        <div className="flex h-10 items-center gap-2 rounded-full bg-zinc-100 px-4 text-small font-semibold text-zinc-900 shadow-lg motion-safe:animate-[sheet-up_180ms_ease-out]">
          <CheckIcon size={16} line={2.25} className="shrink-0 text-emerald-600" />
          <span>{message}</span>
        </div>
      )}
    </div>
  );

  return { toast: layer ? createPortal(spot, layer) : null, show };
}
