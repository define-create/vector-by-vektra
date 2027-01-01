"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { FIELD_LABEL, SearchField } from "@/components/Field";
import { XIcon } from "@/components/VectorIcons";

interface Player {
  id: string;
  displayName: string;
  rating: number;
  claimed: boolean;
  matchCount: number;
  optOutPredictions?: boolean;
}

interface PlayerSelectorProps {
  /** Above the search, and above the Player once chosen. */
  label: string;
  /** The label for screen readers only, where the screen already shows which Player this is (Admin's Teams). */
  hideLabel?: boolean;
  value: { id?: string; name?: string; rating?: number; matchCount?: number } | null;
  onChange: (value: { id?: string; name?: string; rating?: number; matchCount?: number; claimed?: boolean } | null) => void;
  /** Called when disambiguation state changes — true means "ok to proceed" */
  onDisambiguated?: (confirmed: boolean) => void;
  /** IDs of players already selected elsewhere (excluded from results) */
  excludeIds?: string[];
}

const EMPTY_IDS: string[] = [];

/** A name compared ignoring case and extra spaces. */
function nameKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

export default function PlayerSelector({
  label,
  hideLabel,
  value,
  onChange,
  onDisambiguated,
  excludeIds = EMPTY_IDS,
}: PlayerSelectorProps) {
  const [inputValue, setInputValue] = useState(
    value?.name ?? "",
  );
  const [results, setResults] = useState<Player[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [matchWarning, setMatchWarning] = useState<Player[]>([]);
  const [confirmedNew, setConfirmedNew] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const skipNextSearchRef = useRef(value?.id != null);
  const isSelectedRef = useRef(value?.id != null);
  const searchGenRef = useRef(0);

  const debouncedInput = useDebounce(inputValue, 250);

  // Sync inputValue when parent changes value externally (chip-tap assignment or mode reset)
  useEffect(() => {
    if (value?.id && value.name && value.name !== inputValue) {
      // External assignment (e.g. chip-tap)
      skipNextSearchRef.current = true;
      isSelectedRef.current = true;
      setInputValue(value.name);
      setResults([]);
      setOpen(false);
    } else if (!value && inputValue !== "") {
      // External clear (e.g. admin mode toggle resetting all slots)
      isSelectedRef.current = false;
      setInputValue("");
      setResults([]);
      setMatchWarning([]);
      setConfirmedNew(false);
      setOpen(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value?.id, value?.name]);

  const selectPlayer = useCallback(
    (player: Player) => {
      searchGenRef.current += 1;        // invalidate any in-flight fetch
      skipNextSearchRef.current = true; // block next debounce-triggered search
      isSelectedRef.current = true;     // block excludeIds-triggered re-searches
      setResults([]);                   // clear stale results immediately
      setMatchWarning([]);
      setConfirmedNew(false);
      setInputValue(player.displayName);
      onChange({ id: player.id, name: player.displayName, rating: player.rating, matchCount: player.matchCount, claimed: player.claimed });
      setOpen(false);
      onDisambiguated?.(true);
    },
    [onChange, onDisambiguated],
  );

  const clearSelection = useCallback(() => {
    searchGenRef.current += 1;         // invalidate any in-flight fetch
    skipNextSearchRef.current = true;  // block the debounce-delayed search from stale inputValue
    isSelectedRef.current = false;
    setInputValue("");
    onChange(null);
    setResults([]);
    setMatchWarning([]);
    setConfirmedNew(false);
    setOpen(false);
    onDisambiguated?.(true);
  }, [onChange, onDisambiguated]);

  // Fetch search results when input changes
  useEffect(() => {
    if (!debouncedInput || debouncedInput.length < 1) {
      skipNextSearchRef.current = false;
      setResults([]);
      setMatchWarning([]);
      setOpen(false);
      return;
    }

    // Slot already has a confirmed player — don't re-search on excludeIds changes
    if (isSelectedRef.current) return;

    // Skip re-search triggered by selectPlayer setting inputValue
    if (skipNextSearchRef.current) {
      skipNextSearchRef.current = false;
      return;
    }

    searchGenRef.current += 1;
    const myGen = searchGenRef.current;
    setLoading(true);

    fetch(`/api/players/search?q=${encodeURIComponent(debouncedInput)}`)
      .then((r) => r.json())
      .then((data: { players: Player[] }) => {
        if (myGen !== searchGenRef.current) return;
        const filtered = (data.players ?? []).filter((p) => !excludeIds.includes(p.id));
        const selectable = filtered.filter((p) => !p.optOutPredictions);

        // Exactly one match with exactly the typed name (ignoring case and spaces):
        // auto-select silently. A partial match ("Al" → "Alice") shows the warning.
        if (
          !isSelectedRef.current &&
          selectable.length === 1 &&
          nameKey(selectable[0].displayName) === nameKey(debouncedInput)
        ) {
          selectPlayer(selectable[0]);
          return;
        }

        setResults(filtered);
        // Store warning candidates only for name-only entries
        if (!isSelectedRef.current) {
          setMatchWarning(filtered);
        }
        setOpen(true);
      })
      .catch(() => {
        if (myGen !== searchGenRef.current) return;
        setResults([]);
        setMatchWarning([]);
      })
      .finally(() => {
        if (myGen !== searchGenRef.current) return;
        setLoading(false);
      });
  }, [debouncedInput, excludeIds, selectPlayer]);

  // Close dropdown on outside click
  useEffect(() => {
    function onPointerDown(e: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    isSelectedRef.current = false;
    const v = e.target.value;
    setInputValue(v);
    setMatchWarning([]);
    setConfirmedNew(false);
    // If the user types, clear any previously resolved ID (now it's a name-only entry)
    onChange(v.trim() ? { name: v.trim() } : null);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      setOpen(false);
    }
  };

  const handleConfirmNew = () => {
    setConfirmedNew(true);
    setOpen(false);
    onDisambiguated?.(true);
  };

  // Show warning when: name-only value, results exist, user hasn't confirmed new
  const showWarning = !!(value && !value.id && value.name && matchWarning.length > 0 && !confirmedNew);
  // Suppress dropdown while warning is shown
  const showDropdown = open && !showWarning;

  return (
    <div ref={containerRef}>
      {/* The search, or the Player chosen */}
      <div className="relative">
        {value?.id ? (() => {
          const sel = results.find((p) => p.id === value.id);
          const rating = sel?.rating ?? value.rating;
          const matchCount = sel?.matchCount ?? value.matchCount;
          const meta = rating !== undefined
            ? ` · ${Math.round(rating)} · ${matchCount && matchCount > 0 ? `${matchCount} matches` : "No matches yet"}`
            : "";
          return (
            <div className="flex flex-col gap-1.5">
              <p className={hideLabel ? "sr-only" : FIELD_LABEL}>{label}</p>
              <div className="flex h-12 w-full items-center justify-between rounded-control border border-line bg-card px-4">
                <div className="flex items-baseline min-w-0 flex-1">
                  <span className="text-base text-ink truncate">{value.name}</span>
                  {meta && <span className="text-sm text-emerald-400 shrink-0 ml-1.5">{meta}</span>}
                </div>
                <button
                  type="button"
                  onClick={clearSelection}
                  aria-label="Clear selection"
                  className="relative ml-2 shrink-0 text-meta after:absolute after:-inset-3"
                >
                  <XIcon />
                </button>
              </div>
            </div>
          );
        })() : (
          <SearchField
            label={label}
            hideLabel={hideLabel}
            value={inputValue}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            onFocus={() => {
              if (results.length > 0 && !showWarning) setOpen(true);
            }}
            placeholder="Search or type a name…"
          />
        )}

        {/* Search results dropdown */}
        {showDropdown && (
          <ul className="card absolute z-10 mt-1 w-full px-0 py-1 shadow-lg">
            {loading && (
              <li className="px-4 py-2 text-sm text-zinc-400">Searching…</li>
            )}
            {!loading && results.length === 0 && (
              <li className="px-4 py-2 text-sm text-zinc-400">
                No match — will create an unclaimed player &quot;{inputValue}&quot;
              </li>
            )}
            {!loading &&
              results.map((p) =>
                p.optOutPredictions ? (
                  <li key={p.id}>
                    {/* Can't be picked: all zinc-400, dimmer than a pickable row, yet readable (#123). */}
                    <div className="flex w-full items-center justify-between px-4 py-2 cursor-not-allowed">
                      <span className="flex flex-col">
                        <span className="text-base text-meta">{p.displayName}</span>
                        <span className="text-caption text-meta">Opted out of projections</span>
                      </span>
                      <span className="text-small text-meta">{Math.round(p.rating)}</span>
                    </div>
                  </li>
                ) : (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => selectPlayer(p)}
                      className="flex w-full items-center justify-between px-4 py-2 text-left text-base text-zinc-200 hover:bg-zinc-700"
                    >
                      <span className="flex flex-col">
                        <span>{p.displayName}</span>
                        <span className="text-caption text-meta">
                          {p.matchCount > 0 ? `${p.matchCount} matches` : "No matches yet"}
                        </span>
                      </span>
                      <span className="text-small text-meta">{Math.round(p.rating)}</span>
                    </button>
                  </li>
                )
              )}
          </ul>
        )}
      </div>

      {/* Disambiguation warning — existing players with same name */}
      {showWarning && (
        <div className="rounded-card border border-amber-800/60 bg-amber-900/10 p-4 flex flex-col gap-3">
          <p className="text-sm text-amber-300">
            Players with this name already exist — is one of them the person you mean?
          </p>
          <ul className="flex flex-col gap-2">
            {matchWarning.map((p) => (
              <li key={p.id} className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-zinc-200">{p.displayName}</p>
                  <p className="text-caption text-meta">
                    {p.matchCount > 0 ? `${p.matchCount} matches` : "No matches yet"}
                    {" · "}Rating {Math.round(p.rating)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => selectPlayer(p)}
                  className="rounded-control bg-zinc-700 px-3 py-1.5 text-sm font-medium text-zinc-100 hover:bg-zinc-600 active:bg-zinc-500"
                >
                  Select
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={handleConfirmNew}
            className="self-start text-caption text-meta underline underline-offset-2 hover:text-zinc-200"
          >
            No, this is a new player
          </button>
        </div>
      )}

      {/* New player indicator — shown only after warning dismissed or when no conflict */}
      {value && !value.id && value.name && !showWarning && (
        <p className="text-sm text-amber-400">New player — an unclaimed player will be created</p>
      )}
    </div>
  );
}
