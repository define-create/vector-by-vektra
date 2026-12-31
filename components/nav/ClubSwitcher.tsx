"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ClubChoice } from "@/lib/services/open-club";
import { MAX_CLUB_NAME_LENGTH } from "@/lib/names";
import { clubNameFor } from "@/lib/clubs";
import { deviceTimeZone } from "@/lib/time/club-day";
import { Button } from "@/components/Button";
import { Field } from "@/components/Field";
import { CheckIcon, ChevronDownIcon, PlusIcon } from "@/components/VectorIcons";
import { CLUB_NAME_CLASS, HEADER_BAR_ATTR } from "@/components/nav/HeaderBar";

/** The menu (docs/design.md): the card with a shadow, 280px wide, centred under the Club. */
const MENU_CLASS = "card absolute top-full left-1/2 z-50 mt-1 w-70 -translate-x-1/2 shadow-menu";
/** A menu row: 48px tall, in 16px words. The menu draws hairlines between its rows. */
const ROW_CLASS = "flex min-h-12 w-full items-center gap-3 px-4 text-left text-body hover:bg-raised";

/** Where the dim starts: the foot of the header's bar that holds the switcher. */
function dimTopFor(switcher: HTMLElement | null): number {
  return switcher?.closest(`[${HEADER_BAR_ATTR}]`)?.getBoundingClientRect().bottom ?? 0;
}

/**
 * The open Club's name at the top of the screen (#78). It opens a menu of the
 * Account's Clubs (#143), with the screen below the header dimmed; choosing one
 * opens that Club. At its foot, "Start another Club" (#83) asks for one thing,
 * the name. An Account in no Club sees no menu: its first Match starts its Club.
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
  const rootRef = useRef<HTMLDivElement>(null);
  /** Where the dim starts: the foot of the header's bar. */
  const [dimTop, setDimTop] = useState(0);

  // A turned phone moves the header's foot, so the dim follows it while the menu is open.
  useEffect(() => {
    if (!open) return;
    const follow = () => setDimTop(dimTopFor(rootRef.current));
    window.addEventListener("resize", follow);
    return () => window.removeEventListener("resize", follow);
  }, [open]);

  if (clubs.length === 0 || (clubs.length === 1 && !canStart)) {
    return <span className={CLUB_NAME_CLASS}>{clubName}</span>;
  }

  function openMenu() {
    setDimTop(dimTopFor(rootRef.current));
    setOpen(true);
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
    <div ref={rootRef} className="relative flex min-w-0 max-w-full justify-center">
      <button
        type="button"
        onClick={() => (open ? close() : openMenu())}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={switching}
        className="flex min-w-0 max-w-full items-center gap-1 disabled:opacity-50"
      >
        <span className={CLUB_NAME_CLASS}>{clubName ?? ""}</span>
        <ChevronDownIcon size={18} className="shrink-0 text-meta" />
      </button>
      {open && (
        <>
          <div
            className="fixed inset-x-0 bottom-0 z-40 bg-black/45"
            style={{ top: dimTop }}
            onClick={close}
            aria-hidden="true"
          />
          {newName !== null ? (
            <form onSubmit={start} className={`${MENU_CLASS} space-y-3`}>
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
              <div className="flex justify-end gap-2">
                <Button kind="secondary" small onClick={close}>
                  Cancel
                </Button>
                <Button kind="main" small type="submit" disabled={switching}>
                  Start
                </Button>
              </div>
            </form>
          ) : (
          <div role="menu" aria-label="Your Clubs" className={`${MENU_CLASS} divide-y divide-hairline overflow-hidden p-0`}>
            {clubs.map((c) => {
              const isOpen = c.id === openClubId;
              return (
                <button
                  key={c.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isOpen}
                  onClick={() => choose(c.id)}
                  className={`${ROW_CLASS} text-ink ${isOpen ? "font-semibold" : ""}`}
                >
                  <span className="min-w-0 flex-1 truncate">{c.name}</span>
                  {isOpen && <CheckIcon className="shrink-0 text-action-text" />}
                </button>
              );
            })}
            {canStart && (
              <button
                type="button"
                role="menuitem"
                onClick={() => setNewName(starterName ? clubNameFor(starterName, clubs.length + 1) : "")}
                className={`${ROW_CLASS} font-semibold text-action-text`}
              >
                <PlusIcon className="shrink-0" />
                Start another Club
              </button>
            )}
          </div>
          )}
        </>
      )}
    </div>
  );
}
