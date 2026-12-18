"use client";

import { useState } from "react";
import ConfirmNewPlayer, { matchesText } from "./ConfirmNewPlayer";
import Sheet from "./Sheet";
import { addRow, chosen, errorBox, ghostButton, offButton, primaryButton, searchBox, sheetRow, smallText, textLink, tile } from "./ui";
import { usePlayerSearch } from "./usePlayerSearch";
import { nameKey, normaliseName } from "@/lib/name-key";
import type { RosterPlayer } from "@/lib/services/roster";

export interface RosterSourceEvent {
  name: string;
  roster: string[];
}

interface Suggestion {
  id: string;
  displayName: string;
}

const players = (n: number) => `${n} ${n === 1 ? "Player" : "Players"}`;

/** Sends a Roster change and returns the Roster as it now is. */
async function changeRoster(url: string, init: RequestInit): Promise<RosterPlayer[]> {
  const res = await fetch(url, { headers: { "Content-Type": "application/json" }, ...init });
  const data = (await res.json().catch(() => ({}))) as { players?: RosterPlayer[]; error?: string };
  if (!res.ok || !data.players) throw new Error(data.error);
  return data.players;
}

const post = (body: object) =>
  changeRoster("/api/events/roster", { method: "POST", body: JSON.stringify(body) });

/** Runs one change at a time and keeps its error for the view to show. */
function useChange(onChange: (roster: RosterPlayer[]) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(change: () => Promise<RosterPlayer[]>): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      onChange(await change());
      return true;
    } catch (e) {
      setError((e as Error).message || "The Roster wasn’t changed. Please try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  const alert = error && (
    <p role="alert" className={errorBox}>
      {error}
    </p>
  );
  return { busy, alert, run };
}

/**
 * The Roster of an Event (spec #15): its Players with ✕ to remove, ● on those
 * who joined by being recorded, "+ Add Players", and copying another Event's
 * while it's empty.
 */
export default function RosterView({
  event,
  roster,
  sources,
  suggestions,
  onChange,
  backCloses,
  onBack,
  onClose,
}: {
  event: string;
  roster: RosterPlayer[];
  /** Recent Events whose Roster can be copied. */
  sources: RosterSourceEvent[];
  /** Recent Players, offered before anything is searched. */
  suggestions: Suggestion[];
  onChange: (roster: RosterPlayer[]) => void;
  /** Back leaves the sheet, so Close isn't shown too. */
  backCloses: boolean;
  onBack: () => void;
  onClose: () => void;
}) {
  const [view, setView] = useState<"roster" | "add" | "copy">("roster");
  const { busy, alert, run } = useChange(onChange);

  if (view === "add") {
    return (
      <AddPlayers
        event={event}
        roster={roster}
        suggestions={suggestions}
        onChange={onChange}
        onDone={() => setView("roster")}
        onClose={onClose}
      />
    );
  }
  if (view === "copy") {
    return (
      <CopyRoster
        event={event}
        sources={sources}
        skipLabel="Back"
        skipCloses={false}
        onChange={onChange}
        onDone={() => setView("roster")}
        onClose={onClose}
      />
    );
  }

  const remove = (p: RosterPlayer) =>
    run(() =>
      changeRoster(`/api/events/roster?event=${encodeURIComponent(event)}&playerId=${encodeURIComponent(p.id)}`, {
        method: "DELETE",
      }),
    );

  return (
    <Sheet title="Roster" closeLabel={backCloses ? null : undefined} onClose={onClose}>
      <p className={`${smallText} truncate`}>
        {event} · {players(roster.length)}
      </p>
      {alert}
      <button type="button" className={addRow} onClick={() => setView("add")}>
        + Add Players
      </button>
      {roster.length > 0 ? (
        <>
          <ul className="flex flex-wrap gap-2">
            {roster.map((p) => (
              <li
                key={p.id}
                className="flex max-w-full items-center rounded-full border-2 border-(--em-line) pl-3.5 text-[15px] font-semibold"
              >
                {p.recorded && <span className="mr-1.5 text-(--em-act-text)" role="img" aria-label="Recorded">●</span>}
                <span className="truncate">{p.displayName}</span>
                <button
                  type="button"
                  aria-label={`Remove ${p.displayName}`}
                  disabled={busy}
                  onClick={() => remove(p)}
                  className="grid h-10 w-10 flex-none place-items-center text-[15px]"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
          {roster.some((p) => p.recorded) && (
            <p className={smallText}>
              <span className="text-(--em-act-text)" aria-hidden="true">●</span> Joined by being recorded in a Match
            </p>
          )}
        </>
      ) : (
        <p className="text-[15px]">
          Nobody yet. Players on the Roster come first when you choose names, and everyone you record joins
          automatically.{" "}
          {sources.length > 0 && (
            <button type="button" className={textLink} onClick={() => setView("copy")}>
              Copy one
            </button>
          )}
        </p>
      )}
      <button type="button" className={ghostButton} onClick={onBack}>
        Back
      </button>
    </Sheet>
  );
}

/** Multi-select: recent Players or a search, then one Add for everyone chosen. */
function AddPlayers({
  event,
  roster,
  suggestions,
  onChange,
  onDone,
  onClose,
}: {
  event: string;
  roster: RosterPlayer[];
  suggestions: Suggestion[];
  onChange: (roster: RosterPlayer[]) => void;
  onDone: () => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  /** Chosen so far: existing Players by id, and confirmed new names. */
  const [picked, setPicked] = useState<Suggestion[]>([]);
  const [newNames, setNewNames] = useState<string[]>([]);
  const [confirming, setConfirming] = useState<string | null>(null);
  const { busy, alert, run } = useChange(onChange);

  const onRoster = (id: string) => roster.some((p) => p.id === id);
  const isPicked = (id: string) => picked.some((p) => p.id === id);
  const q = normaliseName(query);
  const { shown, canAddNew } = usePlayerSearch(q, onRoster);

  function toggle(p: Suggestion) {
    setPicked((all) => (all.some((x) => x.id === p.id) ? all.filter((x) => x.id !== p.id) : [...all, p]));
  }
  function choose(p: Suggestion) {
    if (!isPicked(p.id)) toggle(p);
    setConfirming(null);
    setQuery("");
  }
  function addNew(name: string) {
    setNewNames((all) => (all.some((n) => nameKey(n) === nameKey(name)) ? all : [...all, name]));
    setConfirming(null);
    setQuery("");
  }

  if (confirming) {
    return (
      <Sheet title="Add Players" onClose={onClose}>
        <ConfirmNewPlayer
          name={confirming}
          similar={shown}
          onPick={choose}
          onAdd={() => addNew(confirming)}
          onBack={() => setConfirming(null)}
        />
      </Sheet>
    );
  }

  const recent = suggestions.filter((p) => !onRoster(p.id));
  // Chosen Players who came from a search stay on screen, first.
  const found = picked.filter((p) => !recent.some((r) => r.id === p.id));
  const total = picked.length + newNames.length;

  async function add() {
    const done = await run(() =>
      post({
        event,
        playerIds: picked.map((p) => p.id),
        newNames: newNames.map((name) => ({ name, confirmed: true })),
      }),
    );
    if (done) onDone();
  }

  const nameButton = (key: string, label: string, on: boolean, onClick: () => void) => (
    <button key={key} type="button" aria-pressed={on} className={`${tile} ${on ? chosen : ""}`} onClick={onClick}>
      {label}
    </button>
  );

  return (
    <Sheet title="Add Players" onClose={onClose}>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search or add a Player"
        autoComplete="off"
        aria-label="Search or add a Player"
        className={searchBox}
      />
      {q ? (
        <>
          {shown.map((p) =>
            p.optOutPredictions ? (
              <div key={p.id} className={`${sheetRow} cursor-not-allowed opacity-60`} aria-disabled="true">
                <span className="truncate">{p.displayName}</span>
                <small className={smallText}>Opted out of projections</small>
              </div>
            ) : (
              <button
                key={p.id}
                type="button"
                className={`${sheetRow} ${isPicked(p.id) ? chosen : ""}`}
                onClick={() => choose(p)}
              >
                <span className="truncate">{p.displayName}</span>
                <small className={smallText}>{matchesText(p.matchCount)}</small>
              </button>
            ),
          )}
          {canAddNew && (
            <button type="button" className={addRow} onClick={() => setConfirming(q)}>
              + &ldquo;{q}&rdquo; is a new Player
            </button>
          )}
        </>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          {newNames.map((name) =>
            nameButton(`new:${name}`, name, true, () => setNewNames((all) => all.filter((n) => n !== name))),
          )}
          {[...found, ...recent].map((p) => nameButton(p.id, p.displayName, isPicked(p.id), () => toggle(p)))}
        </div>
      )}
      {alert}
      {total > 0 && !busy ? (
        <button type="button" className={primaryButton} onClick={add}>
          Add {players(total)}
        </button>
      ) : (
        <button type="button" className={offButton} disabled>
          {busy ? "Adding…" : "Add Players"}
        </button>
      )}
      <button type="button" className={ghostButton} onClick={onDone}>
        Back
      </button>
    </Sheet>
  );
}

/** "Copy a Roster": recent Events with their Players, or skip. */
export function CopyRoster({
  event,
  sources,
  skipLabel,
  skipCloses,
  onChange,
  onDone,
  onClose,
}: {
  event: string;
  sources: RosterSourceEvent[];
  skipLabel: string;
  /** Skipping leaves the sheet, so Close isn't shown too. */
  skipCloses: boolean;
  onChange: (roster: RosterPlayer[]) => void;
  onDone: () => void;
  onClose: () => void;
}) {
  const { busy, alert, run } = useChange(onChange);
  return (
    <Sheet title="Copy a Roster" closeLabel={skipCloses ? null : undefined} onClose={onClose}>
      <p className={`${smallText} truncate`}>For {event}</p>
      {alert}
      {sources.map((s) => (
        <button
          key={s.name}
          type="button"
          className={sheetRow}
          disabled={busy}
          onClick={async () => {
            if (await run(() => post({ event, copyFrom: s.name }))) onDone();
          }}
        >
          <span className="grid min-w-0 gap-0.5">
            <span className="truncate">{s.name}</span>
            <small className={`${smallText} truncate`}>
              {players(s.roster.length)} · {s.roster.join(", ")}
            </small>
          </span>
        </button>
      ))}
      <button type="button" className={ghostButton} disabled={busy} onClick={onDone}>
        {skipLabel}
      </button>
    </Sheet>
  );
}
