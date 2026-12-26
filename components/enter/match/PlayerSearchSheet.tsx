"use client";

import { useState } from "react";
import LookAlikeWarning, { useNewPlayer } from "./LookAlikeWarning";
import SearchResults from "./SearchResults";
import Sheet from "./Sheet";
import { searchBox } from "./ui";
import { usePlayerSearch, type FoundPlayer } from "./usePlayerSearch";
import type { DraftPlayer } from "@/lib/enter/draft";
import { normaliseName } from "@/lib/name-key";

/**
 * "Search or add": a search over the Club, with "Add '…' as a new Player". One
 * tap adds the name (#99); when Players with a similar name exist, the
 * look-alike warning comes first.
 */
export default function PlayerSearchSheet({
  isTaken,
  onPick,
  onClose,
}: {
  /** Whether this Player is already in the Match (hidden from the results). */
  isTaken: (id: string) => boolean;
  onPick: (player: DraftPlayer) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");

  const q = normaliseName(query);
  const { shown, canAddNew } = usePlayerSearch(q, isTaken);
  const pick = (p: FoundPlayer) => onPick({ kind: "player", id: p.id, name: p.displayName });
  const addNew = (name: string) => onPick({ kind: "new", name });
  const { warning, lookAlikes, offer } = useNewPlayer(q, shown, addNew);

  if (warning) {
    return (
      <Sheet title="Find a Player" closeLabel="Cancel" onClose={onClose}>
        <LookAlikeWarning name={warning} lookAlikes={lookAlikes} onPick={pick} onAdd={() => addNew(warning)} />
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
      <SearchResults shown={shown} newName={canAddNew ? q : null} onPick={pick} onNew={offer} />
    </Sheet>
  );
}
