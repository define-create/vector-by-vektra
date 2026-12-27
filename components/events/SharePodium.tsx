"use client";

import { useCallback, useState } from "react";
import { BottomSheet } from "@/components/BottomSheet";

/**
 * The Podium heading's Share link (#106). Tapping it makes a frozen link to
 * the Event's Podium, then opens a sheet with its picture, Share… and Copy
 * link. Shown only to a Player who played in the Event.
 */
export function SharePodium({ tag }: { tag: string }) {
  const [link, setLink] = useState<{ token: string; url: string } | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const close = useCallback(() => setOpen(false), []);

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/events/share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tag }),
      });
      const body = (await res.json().catch(() => ({}))) as { token?: string; url?: string; error?: string };
      if (!res.ok || !body.token || !body.url) throw new Error(body.error ?? "Couldn't share the Podium. Try again.");
      setLink({ token: body.token, url: `${window.location.origin}${body.url}` });
      setCopied(false);
      setOpen(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
    } catch {
      setError("Couldn't copy the link.");
    }
  }

  async function shareNative() {
    if (!link) return;
    // Where the phone has no share sheet, Share… copies the link instead.
    if (typeof navigator.share !== "function") return copy();
    try {
      await navigator.share({ title: `${tag} Podium`, url: link.url });
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError("Couldn't share the link.");
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={start}
        disabled={busy}
        className="flex items-center gap-1.5 text-sm font-medium normal-case tracking-normal text-zinc-300 hover:text-zinc-100 disabled:opacity-60"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7" />
          <path d="M16 6l-4-4-4 4" />
          <path d="M12 2v13" />
        </svg>
        Share
      </button>
      {error && !open && <span className="text-xs normal-case tracking-normal text-rose-400">{error}</span>}

      {open && link && (
        <BottomSheet title="Share the Podium" onClose={close}>
          <div className="flex flex-col gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- the picture the link shows, made on request */}
            <img
              src={`/api/og/podium/${link.token}`}
              alt="The shared Podium"
              width={1200}
              height={630}
              className="w-full h-auto rounded-xl border border-zinc-800"
            />
            <p className="text-sm text-zinc-400">Anyone with the link sees this Podium. Nothing else from your Club.</p>
            {error && <p className="text-sm text-rose-400">{error}</p>}
            <button
              type="button"
              onClick={shareNative}
              className="w-full rounded-lg bg-zinc-100 px-4 py-3 text-base font-medium text-zinc-900"
            >
              Share…
            </button>
            <button
              type="button"
              onClick={copy}
              className="w-full rounded-lg border border-zinc-700 px-4 py-3 text-base font-medium text-zinc-100"
            >
              {copied ? "Copied" : "Copy link"}
            </button>
          </div>
        </BottomSheet>
      )}
    </>
  );
}
