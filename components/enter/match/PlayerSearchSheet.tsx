"use client";

import { useState } from "react";
import ConfirmNewPlayer, { matchesText } from "./ConfirmNewPlayer";
import Sheet from "./Sheet";
import { searchBox, sheetRow } from "./ui";
import { usePlayerSearch, type FoundPlayer } from "./usePlayerSearch";
import type { DraftPlayer } from "@/lib/enter/draft";
import { normaliseName } from "@/lib/name-key";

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
  const [confirming, setConfirming] = useState<string | null>(null);

  const q = normaliseName(query);
  const { shown, canAddNew } = usePlayerSearch(q, isTaken);
  const pick = (p: FoundPlayer) => onPick({ kind: "player", id: p.id, name: p.displayName });

  if (confirming) {
    return (
      <Sheet title="Find a Player" closeLabel="Cancel" onClose={onClose}>
        <ConfirmNewPlayer
          name={confirming}
          similar={shown}
          onPick={pick}
          onAdd={() => onPick({ kind: "new", name: confirming })}
          onBack={() => setConfirming(null)}
        />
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
        className={searchBox}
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
        {canAddNew && (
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
