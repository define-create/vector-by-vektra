"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ClubChoice } from "@/lib/services/open-club";
import { MAX_CLUB_NAME_LENGTH } from "@/lib/names";
import { clubNameFor } from "@/lib/clubs";
import { deviceTimeZone } from "@/lib/time/club-day";
import { Button } from "@/components/Button";
import { Field } from "@/components/Field";
import { ChevronDownIcon } from "@/components/VectorIcons";

/** The Club's name in the header: 18px semibold zinc-50, cut short with "…" when long. */
const NAME = "truncate text-headline text-ink";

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
    return <span className={`block max-w-full ${NAME}`}>{clubName}</span>;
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
    <div className="relative flex min-w-0 max-w-full justify-center">
      <button
        type="button"
        onClick={() => (open ? close() : setOpen(true))}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={switching}
        className="flex min-w-0 max-w-full items-center gap-1 disabled:opacity-50"
      >
        <span className={NAME}>{clubName ?? ""}</span>
        <ChevronDownIcon size={18} className="shrink-0 text-meta" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={close} aria-hidden="true" />
          {newName !== null ? (
            <form
              onSubmit={start}
              className="absolute top-full left-1/2 z-50 mt-2 w-64 -translate-x-1/2 space-y-2 rounded-xl border border-zinc-700 bg-zinc-900 p-3 shadow-lg"
            >
              <Field
                label="Club name"
                id="new-club-name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
                maxLength={MAX_CLUB_NAME_LENGTH}
                autoFocus
                problem={startError}
              />
              <div className="flex gap-2">
                <Button kind="secondary" small onClick={close} className="flex-1">
                  Cancel
                </Button>
                <Button kind="main" small type="submit" disabled={switching} className="flex-1">
                  Start
                </Button>
              </div>
            </form>
          ) : (
          <div
            role="menu"
            aria-label="Your Clubs"
            className="absolute top-full left-1/2 z-50 mt-2 min-w-48 -translate-x-1/2 rounded-xl border border-zinc-700 bg-zinc-900 py-1 shadow-lg"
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
