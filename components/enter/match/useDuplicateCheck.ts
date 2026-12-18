import { useEffect, useRef } from "react";
import type { EarlierMatchSummary } from "@/lib/duplicate-warning";
import { toBatchMatch } from "@/lib/enter/draft";
import { matchesToCheck, type Review } from "@/lib/enter/review";

/**
 * Asks the server which complete Matches look already recorded (#42), once
 * each, as they're read, completed, changed or put under another Event.
 *
 * Nothing waits for it and a failure says nothing, because submitting checks
 * again. After a failure, the next change to the review asks again.
 */
export function useDuplicateCheck(
  review: Review,
  onFound: (found: { key: string; existing: EarlierMatchSummary }[]) => void,
) {
  const asked = useRef(new Set<string>());
  const found = useRef(onFound);

  useEffect(() => {
    found.current = onFound;
  });

  useEffect(() => {
    const matches = matchesToCheck(review).filter((m) => !asked.current.has(m.key));
    if (matches.length === 0) return;
    for (const m of matches) asked.current.add(m.key);

    (async () => {
      try {
        const res = await fetch("/api/matches/check", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ event: review.event, matches: matches.map((m) => toBatchMatch(m.draft, false)) }),
        });
        if (!res.ok) throw new Error(`status ${res.status}`);
        const { duplicates } = (await res.json()) as { duplicates: { index: number; existing?: EarlierMatchSummary }[] };
        const earlier = duplicates.flatMap(({ index, existing }) =>
          existing && matches[index] ? [{ key: matches[index].key, existing }] : [],
        );
        if (earlier.length > 0) found.current(earlier);
      } catch {
        for (const m of matches) asked.current.delete(m.key);
      }
    })();
  }, [review]);
}
