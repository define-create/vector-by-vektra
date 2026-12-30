"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckIcon } from "@/components/VectorIcons";

/** How long a toast stays: long enough to read two or three words. */
const SHOWN_FOR_MS = 2500;

/**
 * The toast (docs/design.md), for small confirmations such as "Link copied": a 40px zinc-100 pill
 * with zinc-900 words and a check, above the tab bar and any sheet. It goes away by itself, and
 * screen readers announce it: the spot it appears in is always there, so its words are heard.
 *
 *   const { toast, show } = useToast();
 *   … show("Link copied") … {toast}
 */
export function useToast() {
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const show = useCallback((words: string) => {
    clearTimeout(timer.current);
    setMessage(words);
    timer.current = setTimeout(() => setMessage(null), SHOWN_FOR_MS);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  const toast = (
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

  return { toast, show };
}
