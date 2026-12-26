"use client";

import { useState } from "react";
import LookAlikeWarning, { useNewPlayer } from "./LookAlikeWarning";
import SearchResults from "./SearchResults";
import { searchBox, smallText } from "./ui";
import { usePlayerSearch, type FoundPlayer } from "./usePlayerSearch";
import type { DraftPlayer } from "@/lib/enter/draft";
import { normaliseName } from "@/lib/name-key";

interface SearchProps {
  /** Whether this Player is already in the Match (hidden from the results). */
  isTaken: (id: string) => boolean;
  onPick: (player: DraftPlayer) => void;
  autoFocus?: boolean;
}

/**
 * A search over the Club, with "Add '…' as a new Player": one tap adds the
 * name (#99), after the look-alike warning when Players with a similar name
 * exist. The body of Search or add, and of the open name field (#100).
 */
export default function PlayerSearch({ isTaken, onPick, label, autoFocus = false }: SearchProps & { label: string }) {
  const [query, setQuery] = useState("");
  const q = normaliseName(query);
  const { shown, canAddNew } = usePlayerSearch(q, isTaken);
  const pick = (p: FoundPlayer) => onPick({ kind: "player", id: p.id, name: p.displayName });
  const addNew = (name: string) => onPick({ kind: "new", name });
  const { warning, lookAlikes, offer } = useNewPlayer(q, shown, addNew);

  if (warning) {
    return <LookAlikeWarning name={warning} lookAlikes={lookAlikes} onPick={pick} onAdd={() => addNew(warning)} />;
  }
  return (
    <>
      <input
        autoFocus={autoFocus}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={label}
        autoComplete="off"
        aria-label={label}
        className={searchBox}
      />
      <SearchResults shown={shown} newName={canAddNew ? q : null} onPick={pick} onNew={offer} />
    </>
  );
}

/**
 * In place of the tiles when the Club has nobody to pick for a place in the
 * Match (#100): the name field, already open. Give it a key per place, so
 * each place starts with an empty field.
 */
export function OpenNameField(props: SearchProps) {
  return (
    <div className="grid gap-2">
      <PlayerSearch {...props} label="Type their name" />
      <p className={smallText}>Nobody in your Club yet, so type each name once. Next time they&rsquo;re a tap away.</p>
    </div>
  );
}
