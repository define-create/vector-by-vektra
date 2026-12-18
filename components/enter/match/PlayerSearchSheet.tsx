"use client";

import { useEffect, useRef, useState } from "react";
import Sheet from "./Sheet";
import { ghostButton, primaryButton, sheetRow, warnBox } from "./ui";
import type { DraftPlayer } from "@/lib/enter/draft";
import { nameKey } from "@/lib/name-key";

interface FoundPlayer {
  id: string;
  displayName: string;
  matchCount: number;
  optOutPredictions?: boolean;
}

const matchesText = (n: number) => (n > 0 ? `${n} matches` : "No matches yet");

/**
 * "Search or add": a search over the Club, with "+ '…' is a new Player". A new
 * name is added only after an explicit confirmation, and when Players with a
 * similar name exist, today's look-alike warning comes first.
 */
export default function PlayerSearchSheet({
  initialQuery = "",
  isTaken,
  onPick,
  onClose,
}: {
  initialQuery?: string;
  /** Whether this Player is already in the Match (hidden from the results). */
  isTaken: (id: string) => boolean;
  onPick: (player: DraftPlayer) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<FoundPlayer[]>([]);
  const [searched, setSearched] = useState("");
  const [confirming, setConfirming] = useState<string | null>(null);
  const searchGen = useRef(0);

  const q = query.trim().replace(/\s+/g, " ");

  useEffect(() => {
    const gen = ++searchGen.current;
    if (!q) return;
    const t = setTimeout(() => {
      fetch(`/api/players/search?q=${encodeURIComponent(q)}`)
        .then((r) => r.json())
        .then((data: { players?: FoundPlayer[] }) => {
          if (gen !== searchGen.current) return;
          setResults((data.players ?? []).filter((p) => !isTaken(p.id)));
          setSearched(q);
        })
        .catch(() => {
          if (gen !== searchGen.current) return;
          setResults([]);
          setSearched(q);
        });
    }, 250);
    return () => clearTimeout(t);
  }, [q, isTaken]);

  // Results belong to the text last searched; an emptied box shows none.
  const shown = q ? results : [];
  const pick = (p: FoundPlayer) => onPick({ kind: "player", id: p.id, name: p.displayName });
  const exact = shown.some((p) => nameKey(p.displayName) === nameKey(q));
  const upToDate = searched === q;

  if (confirming) {
    const lookAlikes = shown.filter((p) => !p.optOutPredictions);
    return (
      <Sheet title="Find a Player" closeLabel="Cancel" onClose={onClose}>
        {lookAlikes.length > 0 ? (
          <>
            <p className={warnBox}>Players with this name already exist — is one of them the person you mean?</p>
            {lookAlikes.map((p) => (
              <button key={p.id} type="button" className={sheetRow} onClick={() => pick(p)}>
                <span className="truncate">{p.displayName}</span>
                <small className="text-sm font-medium text-(--em-sub)">{matchesText(p.matchCount)}</small>
              </button>
            ))}
            <button type="button" className={ghostButton} onClick={() => onPick({ kind: "new", name: confirming })}>
              No, add &ldquo;{confirming}&rdquo; as a new Player
            </button>
          </>
        ) : (
          <>
            <p className={warnBox}>Add &ldquo;{confirming}&rdquo; as a new Player?</p>
            <button type="button" className={primaryButton} onClick={() => onPick({ kind: "new", name: confirming })}>
              Add new Player
            </button>
            <button type="button" className={ghostButton} onClick={() => setConfirming(null)}>
              Back
            </button>
          </>
        )}
      </Sheet>
    );
  }

  return (
    <Sheet title="Find a Player" closeLabel="Cancel" onClose={onClose}>
      <input
        autoFocus
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search or add a Player"
        autoComplete="off"
        aria-label="Search or add a Player"
        className="w-full rounded-xl border-2 border-(--em-line) bg-(--em-bg) p-3 text-[17px] text-(--em-ink) placeholder:text-(--em-sub)"
      />
      <div className="grid gap-2">
        {shown.map((p) =>
          p.optOutPredictions ? (
            <div key={p.id} className={`${sheetRow} cursor-not-allowed opacity-60`} aria-disabled="true">
              <span className="truncate">{p.displayName}</span>
              <small className="text-sm font-medium text-(--em-sub)">Opted out of projections</small>
            </div>
          ) : (
            <button key={p.id} type="button" className={sheetRow} onClick={() => pick(p)}>
              <span className="truncate">{p.displayName}</span>
              <small className="text-sm font-medium text-(--em-sub)">{matchesText(p.matchCount)}</small>
            </button>
          ),
        )}
        {q && upToDate && !exact && (
          <button
            type="button"
            className={`${sheetRow} border-dashed text-(--em-act-text)`}
            onClick={() => setConfirming(q)}
          >
            + &ldquo;{q}&rdquo; is a new Player
          </button>
        )}
      </div>
    </Sheet>
  );
}
