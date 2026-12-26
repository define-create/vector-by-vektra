"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import MoveMatches from "./MoveMatches";
import RosterView, { CopyRoster } from "./RosterView";
import Sheet from "./Sheet";
import { addRow, chosen, errorBox, ghostButton, primaryButton, searchBox, sheetRow, smallText, textLink, warnBox } from "./ui";
import { nameKey, normaliseName } from "@/lib/name-key";
import type { RosterPlayer } from "@/lib/services/roster";
import { clubDayLabel } from "@/lib/time/club-day";
import { TERM_INFO } from "@/lib/explanations";

interface EventSummary {
  name: string;
  matches: number;
  matchesToday: number;
  lastMatchAt: string | null;
  madeByYou: boolean;
  madeBy: string | null;
  /** The names on its Roster. */
  roster: string[];
}

const playersText = (n: number) => `${n} ${n === 1 ? "Player" : "Players"}`;

async function fetchEvents(url: string): Promise<EventSummary[]> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return ((await res.json()) as { events: EventSummary[] }).events;
}

/** "Yesterday · 8 Players · 12 Matches · by you". */
function details(e: EventSummary): string {
  const when = e.lastMatchAt ? clubDayLabel(new Date(e.lastMatchAt), new Date()) : null;
  const by = e.madeByYou ? "you" : e.madeBy;
  return [
    when && when[0]!.toUpperCase() + when.slice(1),
    e.roster.length > 0 && playersText(e.roster.length),
    e.matches === 0 ? "No Matches yet" : `${e.matches} ${e.matches === 1 ? "Match" : "Matches"}`,
    by && `by ${by}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Choosing the Event (spec #15, "Event sheet"): search every Event or create
 * one (then copy a Roster), the current Event with today's Matches and its
 * Roster, the recent Events of every Recorder, the automatic Event, then No
 * Event. An Event you created can be deleted until it has a Match. It can also
 * open straight at the Roster, whose Back then closes the sheet.
 *
 * Switching away from an Event you recorded Matches under today offers to move
 * them too, No Event included. The new one is already chosen by then: closing the offer leaves
 * the Matches where they are.
 */
export default function EventSheet({
  current,
  automatic,
  roster,
  suggestions,
  startAtRoster = false,
  yourMatchesToday,
  onPick,
  onSwitch,
  onMoved,
  onRosterChange,
  onCurrentDeleted,
  onClose,
}: {
  /** Null for No Event, undefined while the default is loading. */
  current: string | null | undefined;
  /** Today's auto-named Event, always offered. */
  automatic: string | null;
  /** The current Event's Roster, or null while it loads. */
  roster: RosterPlayer[] | null;
  /** Recent Players, offered when adding to the Roster. */
  suggestions: { id: string; displayName: string }[];
  startAtRoster?: boolean;
  /** The Matches you recorded today under the current Event, or No Event. */
  yourMatchesToday: number;
  /** Chooses an Event and closes the sheet. */
  onPick: (event: string | null) => void;
  /** Chooses an Event, leaving the sheet open for its next step. */
  onSwitch: (event: string | null) => void;
  /** Today's Matches moved to this Event, which is the current one. */
  onMoved: (event: string | null) => void;
  onRosterChange: (roster: RosterPlayer[]) => void;
  onCurrentDeleted: () => void;
  onClose: () => void;
}) {
  const [recent, setRecent] = useState<EventSummary[] | "failed" | null>(null);
  const [query, setQuery] = useState("");
  /** The last search that answered, and what it was for. */
  const [found, setFound] = useState<{ q: string; events: EventSummary[] }>({ q: "", events: [] });
  const [view, setView] = useState<"events" | "roster" | "copy">(startAtRoster ? "roster" : "events");
  const [creating, setCreating] = useState(false);
  /** Why the Event wasn't created, e.g. a name another Club has (#81). */
  const [createError, setCreateError] = useState<string | null>(null);
  /** The unused Event being deleted, until confirmed. */
  const [deleting, setDeleting] = useState<EventSummary | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  /** The Matches offered to move after a switch, and whether the new Event was just created. */
  const [moving, setMoving] = useState<{ from: string | null; count: number; created: boolean } | null>(null);
  /** Matches moved, so the new Event's Roster isn't empty. */
  const [moved, setMoved] = useState(false);
  const searchGen = useRef(0);

  const q = normaliseName(query);
  const recentList = Array.isArray(recent) ? recent : [];
  const copySources = (into: string) => recentList.filter((e) => e.name !== into && e.roster.length > 0);

  const loadRecent = useCallback(() => {
    fetchEvents("/api/events/recent")
      .then(setRecent)
      .catch(() => setRecent("failed"));
  }, []);
  useEffect(() => loadRecent(), [loadRecent]);

  useEffect(() => {
    const gen = ++searchGen.current;
    if (!q) return;
    const t = setTimeout(() => {
      fetchEvents(`/api/events/search?q=${encodeURIComponent(q)}`)
        .catch(() => [])
        .then((events) => {
          if (gen === searchGen.current) setFound({ q, events });
        });
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  function pick(next: string | null, created = false) {
    const copy = created && next !== null && copySources(next).length > 0;
    const offer = current !== undefined && next !== current && yourMatchesToday > 0;
    if (!offer && !copy) return onPick(next);
    if (offer) setMoving({ from: current, count: yourMatchesToday, created: copy });
    else setView("copy");
    onSwitch(next);
  }

  async function create() {
    setCreating(true);
    setCreateError(null);
    try {
      const res = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: q }),
      });
      const data = (await res.json()) as { event?: string; message?: string };
      if (!res.ok || !data.event) throw new Error(data.message);
      pick(data.event, true);
    } catch (e) {
      setCreateError((e as Error).message || "The Event wasn’t created. Please try again.");
      setCreating(false);
    }
  }

  async function confirmDelete(name: string) {
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/events?name=${encodeURIComponent(name)}`, { method: "DELETE" });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setDeleteError(data.error ?? "The Event wasn’t deleted. Please try again.");
        return;
      }
      setDeleting(null);
      setQuery("");
      setFound({ q: "", events: [] });
      loadRecent();
      if (name === current) onCurrentDeleted();
    } catch {
      setDeleteError("The Event wasn’t deleted. Please try again.");
    } finally {
      setDeleteBusy(false);
    }
  }

  if (view === "roster" && typeof current === "string" && roster) {
    return (
      <RosterView
        event={current}
        roster={roster}
        sources={copySources(current)}
        suggestions={suggestions}
        onChange={onRosterChange}
        backCloses={startAtRoster}
        onBack={() => {
          if (startAtRoster) return onClose();
          loadRecent();
          setView("events");
        }}
        onClose={onClose}
      />
    );
  }

  if (moving && current !== undefined) {
    return (
      <MoveMatches
        from={moving.from}
        to={current}
        count={moving.count}
        onMoved={(event) => {
          setMoved(true);
          onMoved(event);
        }}
        onDone={() => {
          setMoving(null);
          if (moving.created) setView("copy");
          else onClose();
        }}
        onClose={onClose}
      />
    );
  }

  if (view === "copy" && typeof current === "string") {
    return (
      <CopyRoster
        event={current}
        sources={copySources(current)}
        skipLabel={moved ? "Skip" : "Start with an empty Roster"}
        skipCloses
        onChange={onRosterChange}
        onDone={onClose}
        onClose={onClose}
      />
    );
  }

  if (deleting) {
    return (
      <Sheet title="Event" closeLabel={null} onClose={onClose}>
        <p className={warnBox}>
          Delete &ldquo;{deleting.name}&rdquo;? It has no Matches.
          {deleting.roster.length > 0 && ` Its Roster of ${playersText(deleting.roster.length)} goes too.`}
        </p>
        {deleteError && (
          <p role="alert" className={errorBox}>
            {deleteError}
          </p>
        )}
        <button type="button" className={primaryButton} disabled={deleteBusy} onClick={() => confirmDelete(deleting.name)}>
          {deleteBusy ? "Deleting…" : "Delete Event"}
        </button>
        <button
          type="button"
          className={ghostButton}
          disabled={deleteBusy}
          onClick={() => {
            setDeleting(null);
            setDeleteError(null);
          }}
        >
          Keep it
        </button>
      </Sheet>
    );
  }

  const rowClass = (on: boolean) => `${sheetRow} ${on ? chosen : ""}`;
  /** A row that chooses `name`, with Delete beside it for an unused Event of yours. */
  const row = (name: string, content: ReactNode, summary?: EventSummary) => {
    const on = name === current;
    if (!summary?.madeByYou || summary.matches > 0) {
      return (
        <button key={name} type="button" className={rowClass(on)} aria-pressed={on} onClick={() => pick(name)}>
          {content}
        </button>
      );
    }
    return (
      <div key={name} className={`${rowClass(on)} !p-0`}>
        <button
          type="button"
          className="flex min-w-0 flex-1 items-center justify-between gap-2 py-3 pl-3.5 text-left"
          aria-pressed={on}
          onClick={() => pick(name)}
        >
          {content}
        </button>
        <button type="button" className={`${textLink} flex-none self-stretch px-3.5 text-[15px]`} aria-label={`Delete ${name}`} onClick={() => setDeleting(summary)}>
          Delete
        </button>
      </div>
    );
  };
  const eventRow = (e: EventSummary) =>
    row(
      e.name,
      <span className="grid min-w-0 gap-0.5">
        <span className="truncate">{e.name}</span>
        <small className={`${smallText} truncate`}>{details(e)}</small>
      </span>,
      e,
    );
  const simpleRow = (name: string, note: string | null, summary?: EventSummary) =>
    row(
      name,
      <>
        <span className="truncate">{name}</span>
        {note && <small className={`${smallText} flex-none`}>{note}</small>}
      </>,
      summary,
    );

  const others = recentList.filter((e) => e.name !== current && e.name !== automatic);
  const currentSummary = recentList.find((e) => e.name === current);
  // An existing name, ignoring case and spaces, is offered instead of "Create".
  const canCreate = found.q === q && !found.events.some((e) => nameKey(e.name) === nameKey(q));

  return (
    <Sheet title="Event" info={TERM_INFO.event} onClose={onClose}>
      <input
        type="search"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setCreateError(null);
        }}
        placeholder="Find or create an Event…"
        autoComplete="off"
        aria-label="Find or create an Event"
        className={searchBox}
      />
      {q ? (
        <>
          {createError && (
            <p role="alert" className={errorBox}>
              {createError}
            </p>
          )}
          {canCreate && (
            <button
              type="button"
              className={addRow}
              disabled={creating}
              onClick={create}
            >
              <span className="min-w-0 break-words">+ Create Event &ldquo;{q}&rdquo;</span>
            </button>
          )}
          {found.events.map(eventRow)}
        </>
      ) : (
        <>
          {typeof current === "string" &&
            simpleRow(current, Array.isArray(recent) ? `${currentSummary?.matchesToday ?? 0} today` : null, currentSummary)}
          {typeof current === "string" && roster && (
            <button type="button" className={sheetRow} onClick={() => setView("roster")}>
              <span>Roster</span>
              <small className={`${smallText} flex-none`}>
                {playersText(roster.length)} <span aria-hidden="true">›</span>
              </small>
            </button>
          )}
          {others.length > 0 && <h3 className={smallText}>Recent Events</h3>}
          {others.map(eventRow)}
          {recent === "failed" && <p className={smallText}>Recent Events didn&rsquo;t load. You can still search.</p>}
          {automatic && automatic !== current && simpleRow(automatic, "Automatic")}
          <button type="button" className={rowClass(current === null)} aria-pressed={current === null} onClick={() => pick(null)}>
            <span>No Event</span>
          </button>
        </>
      )}
    </Sheet>
  );
}
