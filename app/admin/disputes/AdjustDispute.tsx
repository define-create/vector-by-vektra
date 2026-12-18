"use client";

import { useEffect, useState } from "react";
import ResultEditor, { choicesFrom } from "@/components/enter/match/ResultEditor";
import { toBatchMatch, type DraftPlayer } from "@/lib/enter/draft";
import { asDraft, problemsOf, startReview, type ReadMatch, type ReadName } from "@/lib/enter/review";
import type { Dispute } from "./page";

const player = (p: { id: string; name?: string; displayName?: string }): DraftPlayer => ({
  kind: "player",
  id: p.id,
  name: p.name ?? p.displayName ?? "",
});

/** The proposal as a card to change, before accepting it (#48). */
export default function AdjustDispute({
  dispute,
  busy,
  onAccept,
  onCancel,
}: {
  dispute: Dispute;
  busy: boolean;
  onAccept: (result: object) => void;
  onCancel: () => void;
}) {
  const { match, proposal } = dispute;
  const [review, setReview] = useState(() => {
    const names = proposal.players.map(({ id, name, isNew }): ReadName => {
      // A Player deleted since is a name to settle first.
      const who: DraftPlayer | null = id ? player({ id, name }) : isNew ? { kind: "new", name } : null;
      return { written: who ? "" : name, player: who, unsure: false, guesses: [] };
    });
    const read: ReadMatch = { names: names as unknown as ReadMatch["names"], scores: proposal.scores };
    // The Admin is like any other Player here: nobody is "you".
    return startReview([read], { playerId: null, name: "", canRecordForOthers: true }, null);
  });
  const [roster, setRoster] = useState<DraftPlayer[]>([]);
  const [recent, setRecent] = useState<DraftPlayer[]>([]);

  useEffect(() => {
    // Without them, the Match's own Players and search still work.
    const load = (url: string, use: (data: Record<string, { id: string; displayName: string }[]>) => void) =>
      fetch(url).then((r) => r.json()).then(use).catch(() => {});
    if (match.event) {
      load(`/api/events/roster?${new URLSearchParams({ event: match.event })}`, (d) => setRoster((d.players ?? []).map(player)));
    }
    load("/api/players/recent", (d) => setRecent((d.othersPlayers ?? d.players ?? []).map(player)));
  }, [match.event]);

  const card = review.cards[0]!;
  const ready = problemsOf(review, card).length === 0;

  const accept = () => {
    const { team1, team2, score } = toBatchMatch(asDraft(card), false);
    onAccept({ team1, team2, score });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="enter-screen rounded-xl bg-(--em-bg) p-3 leading-tight text-(--em-ink)" data-scheme="dark">
        <p className="mb-3 text-sm text-(--em-sub)">Change it into the right result: tap a name or a score.</p>
        <ResultEditor
          review={review}
          choices={choicesFrom(roster, [
            ...match.players.map(player),
            ...proposal.players.flatMap(({ id, name }) => (id ? [player({ id, name })] : [])),
            ...recent,
          ])}
          onChange={setReview}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy || !ready}
          onClick={accept}
          className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-500 disabled:opacity-40"
        >
          Accept this result
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onCancel}
          className="rounded-lg border border-zinc-600 px-4 py-2 text-sm text-zinc-300 hover:bg-zinc-800 disabled:opacity-40"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
