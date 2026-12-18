"use client";

import { useCallback, useEffect, useState } from "react";
import AdjustDispute from "./AdjustDispute";
import { acceptButton, sendSettlement, type SettleRequest } from "@/components/disputes/settle";
import { clubMomentLabel } from "@/lib/time/club-day";
import type { DisputeToSettle } from "@/lib/services/disputes";

/** As it arrives: the dates are text. */
export type Dispute = Omit<DisputeToSettle, "raisedAt" | "match"> & {
  raisedAt: string;
  match: Omit<DisputeToSettle["match"], "recordedAt"> & { recordedAt: string };
};

export default function AdminDisputesPage() {
  const [disputes, setDisputes] = useState<Dispute[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/disputes");
      const data = (await res.json()) as { disputes?: Dispute[] };
      if (!res.ok || !data.disputes) throw new Error();
      setDisputes(data.disputes);
      setError(null);
    } catch {
      setError("The Disputes didn’t load. Reload the page to try again.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-zinc-50">Open Disputes</h1>
        <p className="mt-1 text-sm text-zinc-400">
          A disputed Match keeps counting until you settle it. Accepting replaces it with the right result, under the
          same Event and date.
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

      <ul aria-label="Open Disputes" className="flex flex-col gap-3">
        {disputes === null && !error && (
          <li className="rounded-xl border border-zinc-800 px-4 py-6 text-center text-sm text-zinc-500">Loading…</li>
        )}
        {disputes?.length === 0 && (
          <li className="rounded-xl border border-zinc-800 px-4 py-6 text-center text-sm text-zinc-500">
            No open Disputes.
          </li>
        )}
        {disputes?.map((d) => (
          <DisputeRow
            key={d.id}
            dispute={d}
            onSettled={(message) => {
              setDone(message);
              void load();
            }}
          />
        ))}
      </ul>
    </div>
  );
}

function DisputeRow({ dispute, onSettled }: { dispute: Dispute; onSettled: (message: string) => void }) {
  const { match } = dispute;
  const [now] = useState(() => new Date());
  const [adjusting, setAdjusting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The right result seems to be recorded already: what to send to accept it anyway. */
  const [duplicate, setDuplicate] = useState<{ text: string; request: SettleRequest } | null>(null);

  const moment = (iso: string) => clubMomentLabel(new Date(iso), now);

  async function settle(request: SettleRequest) {
    setBusy(true);
    setError(null);
    setDuplicate(null);
    const reply = await sendSettlement(`/api/admin/disputes/${dispute.id}/settle`, request);
    if (reply.kind === "settled") return onSettled(reply.message);
    if (reply.kind === "duplicate") setDuplicate({ text: reply.text, request: { ...request, keep: true } });
    else setError(reply.message);
    setBusy(false);
  }

  return (
    <li className="flex flex-col gap-3 rounded-xl border border-zinc-800 p-4">
      <p className="text-sm text-zinc-400">
        Raised by <span className="text-zinc-100">{dispute.raisedBy}</span> {moment(dispute.raisedAt)}
      </p>
      <dl className="flex flex-col gap-3">
        <div>
          <dt className="text-xs font-medium text-zinc-400">Recorded</dt>
          <dd className="text-zinc-100">{match.result}</dd>
          <dd className="text-sm text-zinc-400">
            By {match.recordedBy} {moment(match.recordedAt)}
            {match.event && ` · ${match.event}`}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-zinc-400">Should be</dt>
          <dd className="font-semibold text-zinc-50">{dispute.proposed}</dd>
        </div>
        {dispute.note && (
          <div>
            <dt className="text-xs font-medium text-zinc-400">Note</dt>
            <dd className="text-sm break-words whitespace-pre-wrap text-zinc-200">{dispute.note}</dd>
          </div>
        )}
      </dl>

      {error && (
        <p role="alert" className="rounded-lg bg-rose-900/30 px-4 py-3 text-sm text-rose-400">
          {error}
        </p>
      )}
      {duplicate && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3"
        >
          <p className="text-sm text-amber-100">
            {duplicate.text} If they played twice, accept it anyway. If it was recorded twice, void the disputed one on
            the Matches page, which settles this too.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => settle(duplicate.request)}
            className="rounded-lg bg-zinc-700 px-4 py-2 text-sm font-medium text-zinc-100 transition-colors hover:bg-zinc-600 disabled:opacity-40"
          >
            Accept anyway
          </button>
        </div>
      )}

      {adjusting ? (
        <AdjustDispute
          dispute={dispute}
          busy={busy}
          onAccept={(result) => settle({ action: "accept", result })}
          onCancel={() => {
            setAdjusting(false);
            setError(null);
            setDuplicate(null);
          }}
        />
      ) : (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => settle({ action: "accept" })}
            className={acceptButton}
          >
            Accept
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setAdjusting(true);
              setError(null);
              setDuplicate(null);
            }}
            className="rounded-lg bg-zinc-700 px-4 py-2 text-sm font-medium text-zinc-100 transition-colors hover:bg-zinc-600 disabled:opacity-40"
          >
            Adjust
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => settle({ action: "reject" })}
            className="ml-auto rounded-lg border border-rose-800 px-3 py-2 text-sm text-rose-400 hover:bg-rose-900/30 disabled:opacity-40"
          >
            Reject
          </button>
        </div>
      )}
    </li>
  );
}
