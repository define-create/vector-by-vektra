"use client";

// Merge review requests (#64): merges that shouldn't happen on their own wait
// here. Each shows both Players and their Matches; Approve merges, Decline
// leaves the Account with its own Player.

import { useCallback, useEffect, useState } from "react";
import { clubDateLabel, clubMomentLabel } from "@/lib/time/club-day";
import type { MergeRequestToReview, MergeSide } from "@/lib/services/merge-requests";

/** As it arrives: the dates are text. */
type Side = Omit<MergeSide, "matches"> & { matches: (Omit<MergeSide["matches"][number], "date"> & { date: string })[] };
export type MergeRequestRow = Omit<MergeRequestToReview, "createdAt" | "keep" | "merge"> & {
  createdAt: string;
  keep: Side;
  merge: Side;
};

export default function AdminMergeRequestsPage() {
  const [requests, setRequests] = useState<MergeRequestRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/merge-requests");
      const data = (await res.json()) as { requests?: MergeRequestRow[] };
      if (!res.ok || !data.requests) throw new Error();
      setRequests(data.requests);
      setError(null);
    } catch {
      setError("The merge review requests didn’t load. Reload the page to try again.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-zinc-50">Merge review requests</h1>
        <p className="mt-1 text-sm text-zinc-400">
          Merges that need a second look. Approve merges the second Player into the first; Decline leaves the Account
          with its own Player.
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

      <ul aria-label="Merge review requests" className="flex flex-col gap-3">
        {requests === null && !error && (
          <li className="rounded-xl border border-zinc-800 px-4 py-6 text-center text-sm text-zinc-500">Loading…</li>
        )}
        {requests?.length === 0 && (
          <li className="rounded-xl border border-zinc-800 px-4 py-6 text-center text-sm text-zinc-500">
            No merge review requests waiting.
          </li>
        )}
        {requests?.map((r) => (
          <RequestRow
            key={r.id}
            request={r}
            onDecided={(message) => {
              setDone(message);
              void load();
            }}
          />
        ))}
      </ul>
    </div>
  );
}

const quietButton =
  "rounded-lg bg-zinc-800 px-4 py-2 text-sm font-medium text-zinc-100 transition-colors hover:bg-zinc-700 disabled:opacity-40";
const mainButton =
  "rounded-lg bg-zinc-100 px-4 py-2 text-sm font-medium text-zinc-900 transition-colors hover:bg-white disabled:opacity-40";

function RequestRow({ request, onDecided }: { request: MergeRequestRow; onDecided: (message: string) => void }) {
  const { keep, merge } = request;
  const [now] = useState(() => new Date());
  const [asking, setAsking] = useState<"approve" | "decline" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function decide(decision: "approve" | "decline") {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/merge-requests/${request.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
      if (res.ok) return onDecided(data.message ?? "Done.");
      setError(data.error ?? "That didn’t work. Please try again.");
    } catch {
      setError("That didn’t work. Please try again.");
    }
    setAsking(null);
    setBusy(false);
  }

  const question =
    asking === "approve"
      ? `Merge ${merge.name} into ${keep.name}? All of ${merge.name}'s Matches move to ${keep.name}. This can't be undone.`
      : merge.inviteClaimed
        ? `Decline? ${merge.name} goes back to Unclaimed, and ${keep.name} keeps their own Player.`
        : "Decline? Both Players stay as they are.";

  return (
    <li aria-label={`Merge ${merge.name} into ${keep.name}`} className="flex flex-col gap-3 rounded-xl border border-zinc-800 p-4">
      <div>
        <p className="text-sm text-zinc-200">{request.reason}</p>
        <p className="text-xs text-zinc-500">Asked {clubMomentLabel(new Date(request.createdAt), now)}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <PlayerSide label="Keeps" side={keep} now={now} />
        <PlayerSide label="Merges in" side={merge} now={now} />
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-rose-900/30 px-4 py-3 text-sm text-rose-400">
          {error}
        </p>
      )}

      {asking ? (
        <div className="flex flex-col gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3">
          <p className="text-sm text-amber-100">{question}</p>
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={() => decide(asking)} className={mainButton}>
              {asking === "approve" ? "Merge" : "Decline request"}
            </button>
            <button type="button" disabled={busy} onClick={() => setAsking(null)} className={quietButton}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="flex gap-2">
          <button type="button" onClick={() => setAsking("approve")} className={mainButton}>
            Approve
          </button>
          <button type="button" onClick={() => setAsking("decline")} className={quietButton}>
            Decline
          </button>
        </div>
      )}
    </li>
  );
}

function PlayerSide({ label, side, now }: { label: string; side: Side; now: Date }) {
  const facts = [
    `${side.matchCount} ${side.matchCount === 1 ? "Match" : "Matches"}`,
    side.guest ? "Guest" : side.account ? `Account: ${side.account}` : "No Account",
    ...(side.inviteClaimed ? ["Claimed with an Invite"] : []),
  ];
  return (
    <section role="group" aria-label={label} className="flex flex-col gap-2 rounded-lg bg-zinc-900 p-3">
      <p className="text-xs font-medium text-zinc-400">{label}</p>
      <h3 className="font-semibold text-zinc-50">{side.name}</h3>
      <p className="text-xs text-zinc-400">{facts.join(" · ")}</p>
      {side.matches.length > 0 && (
        <ul className="flex flex-col gap-1">
          {side.matches.map((m) => (
            <li key={m.id} className="flex justify-between gap-2 text-sm">
              <span className="text-zinc-200">{m.result}</span>
              <span className="shrink-0 text-zinc-500">{clubDateLabel(new Date(m.date), now)}</span>
            </li>
          ))}
        </ul>
      )}
      {side.matchCount > side.matches.length && (
        <p className="text-xs text-zinc-500">Showing the newest {side.matches.length}</p>
      )}
    </section>
  );
}
