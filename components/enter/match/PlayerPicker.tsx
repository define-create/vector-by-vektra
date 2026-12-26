"use client";

import { useEffect, useRef, useState } from "react";
import LookAlikeWarning, { AddNewPlayerButton, useNewPlayer } from "./LookAlikeWarning";
import SearchResults from "./SearchResults";
import Sheet from "./Sheet";
import { searchBox, sheetRow, smallText, tile } from "./ui";
import { usePlayerSearch, type FoundPlayer } from "./usePlayerSearch";
import type { DraftPlayer } from "@/lib/enter/draft";
import { lastPlayedText, personKey, properName, type ReadName } from "@/lib/enter/review";
import { normaliseName } from "@/lib/name-key";

/** Who is offered in the review: the Roster first, then recent Players. */
export interface Choices {
  roster: DraftPlayer[];
  recent: DraftPlayer[];
}

/**
 * Choosing who a name on a review card is (#41), always in the same order:
 * best guesses, the Roster, recent Players, a search over the Club, then "Add
 * '…' as a new Player": one tap (#99), after the look-alike warning when
 * Players with a similar name exist.
 */
export default function PlayerPicker({
  name,
  choices,
  isTaken,
  startAtNew = false,
  swap,
  onPick,
  onSwap,
  onClose,
}: {
  name: ReadName;
  choices: Choices;
  /** Whether this Player is already in the Match (not offered again). */
  isTaken: (player: DraftPlayer) => boolean;
  /** Opens at adding the written name as a new Player: at once, unless look-alikes exist. */
  startAtNew?: boolean;
  /** The other Team's Players, offered to change places with this one. */
  swap?: { slot: number; player: DraftPlayer }[];
  onPick: (player: DraftPlayer) => void;
  onSwap?: (slot: number) => void;
  onClose: () => void;
}) {
  const open = !name.player && name.written !== "";
  const written = open ? properName(name.written) : "";

  const [query, setQuery] = useState("");

  const typed = normaliseName(query);
  const q = typed || written; // the written name is looked up straight away
  const { shown, searchedIt, searchFailed, canAddNew } = usePlayerSearch(q, (id) =>
    isTaken({ kind: "player", id, name: "" }),
  );
  const pickFound = (p: FoundPlayer) => onPick({ kind: "player", id: p.id, name: p.displayName });
  const addNew = (newName: string) => onPick({ kind: "new", name: newName });
  const { warning, lookAlikes, offer } = useNewPlayer(q, shown, addNew);

  // "New Player" on a review card is the one tap: once the search answers, the
  // written name is added, just once, or warned about when anyone looks alike.
  // A failed search can't look for anyone, so it waits for a tap instead.
  const answeredOnOpen = startAtNew && searchedIt && !searchFailed;
  const alikeCount = lookAlikes.length;
  const addedOnOpen = useRef(false);
  useEffect(() => {
    if (!answeredOnOpen || alikeCount > 0 || addedOnOpen.current) return;
    addedOnOpen.current = true;
    onPick({ kind: "new", name: written });
  }, [answeredOnOpen, alikeCount, onPick, written]);
  const warnedName = warning ?? (answeredOnOpen && alikeCount > 0 ? written : null);

  const title = open ? `Who is “${name.written}”?` : name.player ? `Change ${name.player.name}` : "Choose a Player";

  if (warnedName) {
    return (
      <Sheet title={title} closeLabel="Cancel" onClose={onClose}>
        <LookAlikeWarning name={warnedName} lookAlikes={lookAlikes} onPick={pickFound} onAdd={() => addNew(warnedName)} />
      </Sheet>
    );
  }
  if (startAtNew) {
    return (
      <Sheet title={title} closeLabel="Cancel" onClose={onClose}>
        {searchFailed ? (
          <>
            <p className={smallText}>Couldn&rsquo;t look for Players with this name.</p>
            <AddNewPlayerButton name={written} onAdd={addNew} />
          </>
        ) : (
          <p className={smallText}>Looking for Players with this name…</p>
        )}
      </Sheet>
    );
  }

  const label = (p: DraftPlayer) => (p.kind === "me" ? `${p.name} (you)` : p.name);
  const group = (heading: string, players: DraftPlayer[]) => {
    const free = players.filter((p) => !isTaken(p));
    return (
      free.length > 0 && (
        <section aria-label={heading} className="grid gap-2">
          <h3 className={smallText}>{heading}</h3>
          <div className="grid grid-cols-3 gap-2">
            {free.map((p) => (
              <button key={personKey(p)} type="button" className={tile} onClick={() => onPick(p)}>
                {label(p)}
              </button>
            ))}
          </div>
        </section>
      )
    );
  };
  const guesses = open ? name.guesses.filter((p) => !isTaken(p)) : [];

  return (
    <Sheet title={title} closeLabel="Cancel" onClose={onClose}>
      {!typed && swap && swap.length > 0 && (
        <section aria-label="Swap with" className="grid gap-2">
          <h3 className={smallText}>On the other Team: swap with</h3>
          <div className="grid grid-cols-2 gap-2">
            {swap.map(({ slot, player }) => (
              <button key={slot} type="button" className={tile} onClick={() => onSwap?.(slot)}>
                {label(player)}
              </button>
            ))}
          </div>
        </section>
      )}
      {!typed && guesses.length > 0 && (
        <section aria-label="Best guesses" className="grid gap-2">
          <h3 className={smallText}>Best guesses</h3>
          {guesses.map((p) => (
            <button key={personKey(p)} type="button" className={sheetRow} onClick={() => onPick(p)}>
              <span className="truncate">{label(p)}</span>
              {p.kind === "player" && name.outside && p.id in name.outside && (
                <small className="text-sm font-medium text-(--em-sub)">{lastPlayedText(name.outside[p.id] ?? null)}</small>
              )}
            </button>
          ))}
        </section>
      )}
      {!typed && group("On the Roster", choices.roster)}
      {!typed && group("Recent Players", choices.recent)}
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search or add a Player"
        autoComplete="off"
        aria-label="Search or add a Player"
        className={searchBox}
      />
      <SearchResults
        shown={typed ? shown : []}
        newName={canAddNew ? q : null}
        onPick={pickFound}
        onNew={offer}
      />
    </Sheet>
  );
}
