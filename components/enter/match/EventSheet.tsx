"use client";

import { useState } from "react";
import Sheet from "./Sheet";
import { sheetRow } from "./ui";
import { nameKey } from "@/lib/enter/draft";

/**
 * Choosing the Event, for now: search the Events (Tags) you've recorded under,
 * create one by typing its name, or pick No Event. The full Event sheet
 * (Rosters, recent Events of every Recorder) replaces it later in spec #15.
 */
export default function EventSheet({
  current,
  events,
  onPick,
  onClose,
}: {
  current: string | null;
  /** Your Events, most recent first. */
  events: string[];
  onPick: (event: string | null) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const q = query.trim().replace(/\s+/g, " ");

  const all = [...new Set([...(current ? [current] : []), ...events])];
  const shown = (q ? all.filter((e) => e.toLowerCase().includes(q.toLowerCase())) : all).slice(0, 8);
  // An existing name, ignoring case and spaces, offers that Event instead.
  const existing = all.find((e) => nameKey(e) === nameKey(q));

  const row = (on: boolean) => `${sheetRow} ${on ? "!border-(--em-act) text-(--em-act-text)" : ""}`;

  return (
    <Sheet title="Event" onClose={onClose}>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Find or create an Event…"
        autoComplete="off"
        aria-label="Find or create an Event"
        className="w-full rounded-xl border-2 border-(--em-line) bg-(--em-bg) p-3 text-[17px] text-(--em-ink) placeholder:text-(--em-sub)"
      />
      {q && !existing && (
        <button type="button" className={`${sheetRow} border-dashed text-(--em-act-text)`} onClick={() => onPick(q)}>
          + Create Event &ldquo;{q}&rdquo;
        </button>
      )}
      {shown.map((e) => (
        <button key={e} type="button" className={row(e === current)} aria-pressed={e === current} onClick={() => onPick(e)}>
          <span className="truncate">{e}</span>
        </button>
      ))}
      <button type="button" className={row(current === null)} aria-pressed={current === null} onClick={() => onPick(null)}>
        <span>No Event</span>
      </button>
    </Sheet>
  );
}
