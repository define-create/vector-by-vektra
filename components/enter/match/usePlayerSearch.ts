import { useEffect, useRef, useState } from "react";
import { nameKey } from "@/lib/name-key";

export interface FoundPlayer {
  id: string;
  displayName: string;
  matchCount: number;
  optOutPredictions?: boolean;
  /** Their latest Match in the open Club (#80). */
  lastPlayed?: { at: string; event: string | null } | null;
  /** In a merge review no Admin has decided yet (#80). */
  waitingMerge?: boolean;
}

/** Searches the Club as `q` is typed, leaving out anyone `isTaken`. */
export function usePlayerSearch(q: string, isTaken: (id: string) => boolean) {
  const [results, setResults] = useState<FoundPlayer[]>([]);
  const [searched, setSearched] = useState("");
  const [failed, setFailed] = useState(false);
  const searchGen = useRef(0);

  useEffect(() => {
    const gen = ++searchGen.current;
    if (!q) return;
    const t = setTimeout(() => {
      fetch(`/api/players/search?q=${encodeURIComponent(q)}`)
        .then((r) => r.json())
        .then((data: { players?: FoundPlayer[] }) => {
          if (gen !== searchGen.current) return;
          setResults(data.players ?? []);
          setFailed(false);
          setSearched(q);
        })
        .catch(() => {
          if (gen !== searchGen.current) return;
          setResults([]);
          setFailed(true);
          setSearched(q);
        });
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  // Results belong to the text last searched; an emptied box shows none.
  const shown = q ? results.filter((p) => !isTaken(p.id)) : [];
  const searchedIt = q !== "" && searched === q;
  return {
    shown,
    /** The search for `q` answered. */
    searchedIt,
    /** That answer was a failure, so nobody alike could be looked for. */
    searchFailed: searchedIt && failed,
    /** It answered, and no Player has exactly that name. */
    canAddNew: searchedIt && !shown.some((p) => nameKey(p.displayName) === nameKey(q)),
  };
}
