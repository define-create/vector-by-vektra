"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ClubChoice } from "@/lib/services/open-club";

/**
 * The open Club's name at the top of the screen (#78). When the Account is in
 * more than one Club it opens a list of them; choosing one opens that Club.
 * Someone in only one Club sees just its name.
 */
export function ClubSwitcher({
  clubName,
  clubs,
  openClubId,
  onSwitched,
}: {
  clubName: string | null;
  clubs: ClubChoice[];
  openClubId: string | null;
  /** Called once the Club is open, before the screen refreshes. */
  onSwitched?: () => Promise<unknown> | void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [switching, setSwitching] = useState(false);

  if (clubs.length < 2) {
    return <span className="text-sm font-medium text-zinc-400">{clubName ?? ""}</span>;
  }

  async function choose(clubId: string) {
    setOpen(false);
    if (clubId === openClubId) return;
    setSwitching(true);
    try {
      const res = await fetch("/api/account/open-club", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clubId }),
      });
      if (res.ok) {
        await onSwitched?.();
        router.refresh();
      }
    } finally {
      setSwitching(false);
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={switching}
        className="flex items-center gap-1 text-sm font-medium text-zinc-300 hover:text-zinc-100 disabled:opacity-50"
      >
        {clubName ?? ""}
        <span aria-hidden="true" className="text-xs text-zinc-500">▾</span>
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} aria-hidden="true" />
          <div
            role="menu"
            aria-label="Your Clubs"
            className="absolute left-1/2 z-50 mt-2 min-w-48 -translate-x-1/2 rounded-xl border border-zinc-700 bg-zinc-900 py-1 shadow-lg"
          >
            {clubs.map((c) => (
              <button
                key={c.id}
                type="button"
                role="menuitemradio"
                aria-checked={c.id === openClubId}
                onClick={() => choose(c.id)}
                className={`block w-full px-4 py-2.5 text-left text-sm ${
                  c.id === openClubId ? "font-medium text-zinc-50" : "text-zinc-300 hover:bg-zinc-800"
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
