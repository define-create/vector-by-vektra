"use client";

// "Recorded twice?" (#87): pairs of live Matches in the open Club with the
// same Teams, Club Day and score, found after a Club merge or an approved
// merge review. An Admin Voids one copy (the usual Void: Ratings are
// recalculated) or keeps both, which is remembered.

import { useCallback, useEffect, useState } from "react";
import { clubDateLabel, clubMomentLabel } from "@/lib/time/club-day";

interface Copy {
  id: string;
  matchDate: string;
  result: string;
  recordedBy: string;
  recordedAt: string;
}

export interface RecordedTwiceRow {
  id: string;
  copies: [Copy, Copy];
}

const FAILED = "That didn’t work. Please try again.";

const quietButton =
  "rounded-lg bg-zinc-800 px-4 py-2 text-sm font-medium text-zinc-100 transition-colors hover:bg-zinc-700 disabled:opacity-40";
// As the Void confirmation on the Matches screen.
const dangerButton =
  "rounded-xl bg-rose-600 px-3 py-2 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-50";

export default function AdminRecordedTwicePage() {
  const [pairs, setPairs] = useState<RecordedTwiceRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/recorded-twice");
      const data = (await res.json()) as { pairs?: RecordedTwiceRow[] };
      if (!res.ok || !data.pairs) throw new Error();
      setPairs(data.pairs);
      setError(null);
    } catch {
      setError("The list didn’t load. Reload the page to try again.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-zinc-50">Recorded twice?</h1>
        <p className="mt-1 text-sm text-zinc-400">
          Matches with the same Teams, day and score, which may be one Match recorded twice, after a Club merge or a
          merge of two Players. Void one copy, or keep both if they really were two Matches.
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-rose-900/30 px-4 py-3 text-rose-400">
          {error}
        </p>
      )}
      {done && (
        <p role="status" className="rounded-lg bg-emerald-900/30 px-4 py-3 text-emerald-400">
          {done}
        </p>
      )}

      <ul aria-label="Recorded twice?" className="flex flex-col gap-3">
        {pairs === null && !error && (
          <li className="rounded-xl border border-zinc-800 px-4 py-6 text-center text-sm text-zinc-500">Loading…</li>
        )}
        {pairs?.length === 0 && (
          <li className="rounded-xl border border-zinc-800 px-4 py-6 text-center text-sm text-zinc-500">
            No Matches look recorded twice.
          </li>
        )}
        {pairs?.map((p) => (
          <PairRow
            key={p.id}
            pair={p}
            onDone={(message) => {
              setDone(message);
              void load();
            }}
          />
        ))}
      </ul>
    </div>
  );
}

function PairRow({ pair, onDone }: { pair: RecordedTwiceRow; onDone: (message: string) => void }) {
  const [now] = useState(() => new Date());
  /** The copy whose Void is being confirmed. */
  const [voiding, setVoiding] = useState<Copy | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(url: string, body: unknown, message: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      if (res.ok) return onDone(message);
      setError(data.message ?? data.error ?? FAILED);
    } catch {
      setError(FAILED);
    }
    setBusy(false);
  }

  return (
    <li aria-label={pair.copies[0].result} className="flex flex-col gap-3 rounded-xl border border-zinc-800 p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {pair.copies.map((c, i) => (
          <section key={c.id} role="group" aria-label={`Copy ${i + 1}`} className="flex flex-col gap-2 rounded-lg bg-zinc-900 p-3">
            <p className="text-zinc-100">{c.result}</p>
            <p className="text-xs text-zinc-400">
              Played {clubDateLabel(new Date(c.matchDate), now)} · Recorded by {c.recordedBy || "someone"}{" "}
              {clubMomentLabel(new Date(c.recordedAt), now)}
            </p>
            {voiding?.id !== c.id && (
              <button type="button" disabled={busy} onClick={() => setVoiding(c)} className={`self-start ${quietButton}`}>
                Void this copy
              </button>
            )}
          </section>
        ))}
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-rose-900/30 px-4 py-3 text-sm text-rose-400">
          {error}
        </p>
      )}

      {voiding ? (
        <div className="flex flex-col gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3">
          <p className="text-sm text-amber-100">
            Void the copy recorded by {voiding.recordedBy || "someone"}? It stops counting, and Ratings are
            recalculated. The other copy stays.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => send(`/api/admin/matches/${voiding.id}/void`, {}, "Voided. The other copy stays.")}
              className={dangerButton}
            >
              Void Match
            </button>
            <button type="button" disabled={busy} onClick={() => setVoiding(null)} className={quietButton}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => send(`/api/admin/recorded-twice/${pair.id}`, { action: "keep" }, "Kept both. They won’t be listed again.")}
          className={`self-start ${quietButton}`}
        >
          Keep both
        </button>
      )}
    </li>
  );
}
