"use client";

import { useEffect, useRef, useState } from "react";
import Sheet from "./Sheet";
import { sheetRow } from "./ui";
import { nameKey, normaliseName } from "@/lib/name-key";
import { clubDayLabel } from "@/lib/time/club-day";

interface EventSummary {
  name: string;
  matches: number;
  matchesToday: number;
  lastMatchAt: string | null;
  madeByYou: boolean;
  madeBy: string | null;
}

async function fetchEvents(url: string): Promise<EventSummary[]> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return ((await res.json()) as { events: EventSummary[] }).events;
}

/** "Yesterday · 12 Matches · by you". */
function details(e: EventSummary): string {
  const when = e.lastMatchAt ? clubDayLabel(new Date(e.lastMatchAt), new Date()) : null;
  const by = e.madeByYou ? "you" : e.madeBy;
  return [
    when && when[0]!.toUpperCase() + when.slice(1),
    e.matches === 0 ? "No Matches yet" : `${e.matches} ${e.matches === 1 ? "Match" : "Matches"}`,
    by && `by ${by}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Choosing the Event (spec #15, "Event sheet"): search every Event or create
 * one, the current Event with today's Matches, the recent Events of every
 * Recorder, then No Event.
 */
export default function EventSheet({
  current,
  onPick,
  onClose,
}: {
  /** Null for No Event, undefined while the default is loading. */
  current: string | null | undefined;
  onPick: (event: string | null) => void;
  onClose: () => void;
}) {
  const [recent, setRecent] = useState<EventSummary[] | "failed" | null>(null);
  const [query, setQuery] = useState("");
  /** The last search that answered, and what it was for. */
  const [found, setFound] = useState<{ q: string; events: EventSummary[] }>({ q: "", events: [] });
  const [creating, setCreating] = useState(false);
  const [createFailed, setCreateFailed] = useState(false);
  const searchGen = useRef(0);

  const q = normaliseName(query);

  useEffect(() => {
    fetchEvents("/api/events/recent")
      .then(setRecent)
      .catch(() => setRecent("failed"));
  }, []);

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

  async function create() {
    setCreating(true);
    setCreateFailed(false);
    try {
      const res = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: q }),
      });
      const data = (await res.json()) as { event?: string };
      if (!res.ok || !data.event) throw new Error("not created");
      onPick(data.event);
    } catch {
      setCreateFailed(true);
      setCreating(false);
    }
  }

  const rowClass = (on: boolean) => `${sheetRow} ${on ? "!border-(--em-act) text-(--em-act-text)" : ""}`;
  const small = "text-sm font-medium text-(--em-sub)";
  const eventRow = (e: EventSummary) => (
    <button
      key={e.name}
      type="button"
      className={rowClass(e.name === current)}
      aria-pressed={e.name === current}
      onClick={() => onPick(e.name)}
    >
      <span className="grid min-w-0 gap-0.5">
        <span className="truncate">{e.name}</span>
        <small className={`${small} truncate`}>{details(e)}</small>
      </span>
    </button>
  );

  const recentList = Array.isArray(recent) ? recent : [];
  const others = recentList.filter((e) => e.name !== current);
  const today = recentList.find((e) => e.name === current)?.matchesToday ?? 0;
  // An existing name, ignoring case and spaces, is offered instead of "Create".
  const canCreate = found.q === q && !found.events.some((e) => nameKey(e.name) === nameKey(q));

  return (
    <Sheet title="Event" onClose={onClose}>
      <input
        type="search"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setCreateFailed(false);
        }}
        placeholder="Find or create an Event…"
        autoComplete="off"
        aria-label="Find or create an Event"
        className="w-full rounded-xl border-2 border-(--em-line) bg-(--em-bg) p-3 text-[17px] text-(--em-ink) placeholder:text-(--em-sub)"
      />
      {q ? (
        <>
          {createFailed && (
            <p role="alert" className="rounded-xl border-2 border-(--em-lost) px-3 py-2.5 text-[15px] font-semibold">
              The Event wasn&rsquo;t created. Please try again.
            </p>
          )}
          {canCreate && (
            <button
              type="button"
              className={`${sheetRow} border-dashed text-(--em-act-text)`}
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
          {typeof current === "string" && (
            <button type="button" className={rowClass(true)} aria-pressed={true} onClick={() => onPick(current)}>
              <span className="truncate">{current}</span>
              {Array.isArray(recent) && <small className={`${small} flex-none`}>{today} today</small>}
            </button>
          )}
          {others.length > 0 && <h3 className={small}>Recent Events</h3>}
          {others.map(eventRow)}
          {recent === "failed" && <p className={small}>Recent Events didn&rsquo;t load. You can still search.</p>}
          <button type="button" className={rowClass(current === null)} aria-pressed={current === null} onClick={() => onPick(null)}>
            <span>No Event</span>
          </button>
        </>
      )}
    </Sheet>
  );
}
