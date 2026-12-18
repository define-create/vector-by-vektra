"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import DisputedMark, { amberPill } from "@/components/command/DisputedMark";
import type { RecordedForYou, RecordedMatch } from "@/lib/services/recorded-for-you";
import { clubMomentLabel, clubShortDate } from "@/lib/time/club-day";

/**
 * "Recorded for you": a closed card with a badge for what's new since it was
 * last opened. Opening it shows the Matches and clears the badge.
 */
export default function RecordedForYouList({ matches, unseen }: RecordedForYou) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  // What opening it answered, which may be newer than what the page loaded with.
  const [latest, setLatest] = useState<RecordedMatch[] | null>(null);
  const [seen, setSeen] = useState(false);

  const shown = latest ?? matches;
  if (shown.length === 0) return null;
  const badge = seen ? 0 : unseen;

  async function open() {
    setIsOpen(true);
    setSeen(true);
    try {
      const res = await fetch("/api/matches/recorded-for-you", { method: "POST" });
      if (!res.ok) return;
      setLatest(((await res.json()) as RecordedForYou).matches);
      // So that going back to this screen doesn't bring the old badge back.
      if (badge > 0) router.refresh();
    } catch {
      // The page's own list is showing; the badge returns at the next visit.
    }
  }

  return (
    <div className="px-5 pt-4">
      <div className="rounded-xl bg-zinc-800/60">
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => (isOpen ? setIsOpen(false) : void open())}
          className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left hover:bg-zinc-700/60 transition-colors"
        >
          <span className="text-sm text-zinc-400">Recorded for you ({shown.length})</span>
          {badge > 0 && (
            <span className={amberPill}>{badge} new</span>
          )}
          <span className="ml-auto shrink-0 text-xs text-zinc-500">{isOpen ? "Hide" : "Show"}</span>
        </button>
        {isOpen && (
          <ul className="divide-y divide-zinc-700/40 border-t border-zinc-700/40">
            {shown.map((m) => (
              <RecordedRow key={m.id} match={m} now={new Date()} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function RecordedRow({ match: m, now }: { match: RecordedMatch; now: Date }) {
  return (
    <li className="px-4 py-2">
      <div className="flex items-center gap-2">
        <span className="shrink-0 text-sm text-zinc-500">{clubShortDate(new Date(m.matchDate))}</span>
        <span
          className={`w-12 shrink-0 text-sm font-semibold ${
            m.outcome === "win" ? "text-emerald-400" : "text-rose-400"
          }`}
        >
          {m.outcome === "win" ? "WIN" : "LOSS"}
        </span>
        <span className="ml-auto shrink-0 text-sm tabular-nums text-zinc-500">{m.score}</span>
      </div>
      <p className="mt-0.5 text-sm text-zinc-400">
        with {m.partner} · vs. {m.opponents.join(" & ")}
      </p>
      <div className="mt-0.5 flex items-end justify-between gap-3">
        <p className="text-xs text-zinc-500">
          Recorded by {m.recordedBy} {clubMomentLabel(new Date(m.recordedAt), now)}
          {m.event && ` · ${m.event}`}
        </p>
        {m.disputed ? (
          <DisputedMark matchId={m.id} />
        ) : (
          m.canDispute && (
            <Link
              href={`/enter/dispute/${m.id}`}
              aria-label={`Dispute ${m.outcome === "win" ? "the win" : "the loss"} ${m.score} with ${m.partner}`}
              className="shrink-0 rounded-full border border-zinc-600 px-3 py-1 text-xs text-zinc-400 hover:border-zinc-400 hover:text-zinc-200 transition-colors"
            >
              Dispute
            </Link>
          )
        )}
      </div>
    </li>
  );
}
