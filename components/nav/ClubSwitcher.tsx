"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ClubChoice } from "@/lib/services/open-club";
import { MAX_CLUB_NAME_LENGTH } from "@/lib/names";
import { clubNameFor } from "@/lib/clubs";
import { deviceTimeZone } from "@/lib/time/club-day";

/**
 * The open Club's name at the top of the screen (#78). It opens a list of the
 * Account's Clubs; choosing one opens that Club. At its foot, "Start another
 * Club" (#83) asks for one thing, the name. An Account in no Club sees no
 * list: its first Match starts its Club.
 */
export function ClubSwitcher({
  clubName,
  clubs,
  openClubId,
  starterName,
  canStart = true,
  onSwitched,
}: {
  clubName: string | null;
  clubs: ClubChoice[];
  openClubId: string | null;
  /** The Account's name, for naming another Club ("Sam's games 2"). */
  starterName?: string;
  /** Whether the Account may start another Club here: not a Guest (#83). */
  canStart?: boolean;
  /** Called once a Club is open, before the screen refreshes. */
  onSwitched?: () => Promise<unknown> | void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  /** The new Club's name while starting one; null otherwise. */
  const [newName, setNewName] = useState<string | null>(null);
  const [startError, setStartError] = useState<string | null>(null);

  if (clubs.length === 0 || (clubs.length === 1 && !canStart)) {
    return <span className="text-sm font-medium text-zinc-400">{clubName ?? ""}</span>;
  }

  function close() {
    setOpen(false);
    setNewName(null);
    setStartError(null);
  }

  async function start(e: React.FormEvent) {
    e.preventDefault();
    setStartError(null);
    setSwitching(true);
    try {
      const res = await fetch("/api/clubs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName, timeZone: deviceTimeZone() }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!res.ok) {
        setStartError(data.message ?? data.error ?? "Something went wrong. Please try again.");
        return;
      }
      close();
      await onSwitched?.();
      router.refresh();
    } catch {
      setStartError("Something went wrong. Please try again.");
    } finally {
      setSwitching(false);
    }
  }

  async function choose(clubId: string) {
    close();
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
        onClick={() => (open ? close() : setOpen(true))}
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
          <div className="fixed inset-0 z-40" onClick={close} aria-hidden="true" />
          {newName !== null ? (
            <form
              onSubmit={start}
              className="absolute left-1/2 z-50 mt-2 w-64 -translate-x-1/2 space-y-2 rounded-xl border border-zinc-700 bg-zinc-900 p-3 shadow-lg"
            >
              <label htmlFor="new-club-name" className="block text-sm text-zinc-400">
                Club name
              </label>
              <input
                id="new-club-name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
                maxLength={MAX_CLUB_NAME_LENGTH}
                autoFocus
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-base outline-none focus:border-zinc-600"
              />
              {startError && <p className="text-sm text-red-400">{startError}</p>}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={close}
                  className="flex-1 rounded-lg border border-zinc-700 px-3 py-2 text-sm font-medium text-zinc-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={switching}
                  className="flex-1 rounded-lg bg-zinc-100 px-3 py-2 text-sm font-medium text-zinc-900 disabled:opacity-50"
                >
                  Start
                </button>
              </div>
            </form>
          ) : (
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
            {canStart && (
              <>
            <div className="my-1 border-t border-zinc-800" />
            <button
              type="button"
              role="menuitem"
              onClick={() => setNewName(starterName ? clubNameFor(starterName, clubs.length + 1) : "")}
              className="block w-full px-4 py-2.5 text-left text-sm text-zinc-300 hover:bg-zinc-800"
            >
              Start another Club
            </button>
              </>
            )}
          </div>
          )}
        </>
      )}
    </div>
  );
}
