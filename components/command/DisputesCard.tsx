"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { amberPill } from "@/components/command/DisputedMark";
import { acceptButton, sendSettlement } from "@/components/disputes/settle";
import type { MyDisputes, MyOpenDispute, MySettledDispute } from "@/lib/services/my-disputes";
import { clubMomentLabel } from "@/lib/time/club-day";
import { Notice } from "@/components/Notice";

/**
 * Disputes on the home screen (#49): open ones on Matches you recorded, which
 * you can accept until midnight on the day you recorded them, open ones you
 * raised, and either kind settled in the last 7 days. Nothing without any.
 *
 * A closed card, like "Recorded for you" (#52), with a badge for what changed
 * since it was last opened. Clear hides what's on it until something changes.
 */
export default function DisputesCard({ onMyMatches, raisedByMe, settled, unseen, asOf }: MyDisputes) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [seen, setSeen] = useState(false);
  // The lists that were cleared. Newer ones, after a refresh, show again.
  const [clearedAsOf, setClearedAsOf] = useState<string | null>(null);
  const [clearError, setClearError] = useState(false);
  // Said here, as the accepted Dispute moves to another list.
  const [done, setDone] = useState<string | null>(null);
  const [now] = useState(() => new Date());

  const count = onMyMatches.length + raisedByMe.length + settled.length;
  if (count === 0 || clearedAsOf === asOf) return null;
  const badge = seen ? 0 : unseen;

  async function open() {
    setIsOpen(true);
    setSeen(true);
    try {
      const res = await fetch("/api/disputes/mine", { method: "POST", body: JSON.stringify({ action: "open" }) });
      // So that going back to this screen doesn't bring the old badge back.
      if (res.ok && badge > 0) router.refresh();
    } catch {
      // The badge returns at the next visit.
    }
  }

  async function clear() {
    setClearedAsOf(asOf);
    // If something changes and it comes back, it comes back closed, with its badge.
    setIsOpen(false);
    setSeen(false);
    setClearError(false);
    try {
      const res = await fetch("/api/disputes/mine", { method: "POST", body: JSON.stringify({ action: "clear", asOf }) });
      if (!res.ok) throw new Error(String(res.status));
      router.refresh();
    } catch {
      setClearedAsOf(null);
      setIsOpen(true);
      setSeen(true);
      setClearError(true);
    }
  }

  return (
    <div className="px-5 pt-4">
      <section aria-label="Disputes" className="card p-0 overflow-hidden">
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => (isOpen ? setIsOpen(false) : void open())}
          className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-zinc-700/60 transition-colors"
        >
          <span className="text-sm text-zinc-400">Disputes ({count})</span>
          {badge > 0 && <span className={amberPill}>{badge} new</span>}
          <span className="ml-auto shrink-0 text-xs text-zinc-500">{isOpen ? "Hide" : "Show"}</span>
        </button>
        {isOpen && (
          <>
            {done && (
              <Notice kind="done" title="Dispute settled" onClose={() => setDone(null)} className="mx-4 mb-2">
                {done}
              </Notice>
            )}
            <List heading="On Matches you recorded" items={onMyMatches}>
              {(d) => <OpenRow key={d.id} dispute={d} now={now} onAccepted={setDone} />}
            </List>
            <List heading="Raised by you" items={raisedByMe}>
              {(d) => <OpenRow key={d.id} dispute={d} now={now} onAccepted={setDone} />}
            </List>
            <List heading="Settled in the last 7 days" items={settled}>
              {(d) => <SettledRow key={d.id} dispute={d} now={now} />}
            </List>
            <div className="flex items-center justify-between gap-3 border-t border-hairline px-4 py-2.5">
              <p className="text-xs text-zinc-500">
                {clearError ? "That didn't work. Try again." : "Clear hides these until something changes."}
              </p>
              <button
                type="button"
                onClick={() => void clear()}
                className="shrink-0 rounded-full border border-zinc-600 px-3 py-1 text-xs text-zinc-400 hover:border-zinc-400 hover:text-zinc-200 transition-colors"
              >
                Clear
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function List<T>({ heading, items, children }: { heading: string; items: T[]; children: (item: T) => React.ReactNode }) {
  if (items.length === 0) return null;
  return (
    <div className="border-t border-hairline">
      <h3 className="px-4 pt-2.5 text-xs font-medium text-zinc-400">{heading}</h3>
      <ul aria-label={heading} className="divide-y divide-hairline">
        {items.map(children)}
      </ul>
    </div>
  );
}

function OpenRow({
  dispute: d,
  now,
  onAccepted,
}: {
  dispute: MyOpenDispute;
  now: Date;
  onAccepted: (message: string) => void;
}) {
  const router = useRouter();
  const [sending, setSending] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<string | null>(null);
  const busy = sending || refreshing;

  async function accept(keep: boolean) {
    setSending(true);
    setError(null);
    setDuplicate(null);
    const reply = await sendSettlement(`/api/disputes/${d.id}/accept`, { action: "accept", keep });
    if (reply.kind === "settled") {
      onAccepted(reply.message);
      startRefresh(() => router.refresh());
    } else if (reply.kind === "duplicate") setDuplicate(reply.text);
    else setError(reply.message);
    setSending(false);
  }

  return (
    <li className="px-4 py-2.5">
      <p className="text-sm text-zinc-200">
        {d.mine ? "You say" : `${d.raisedBy} says`} it should be: <b className="font-semibold text-zinc-50">{d.proposed}</b>
      </p>
      <p className="mt-0.5 text-sm text-zinc-400">
        Recorded{d.recordedBy && ` by ${d.recordedBy}`}: {d.recorded}
      </p>
      {d.note && <p className="mt-0.5 text-sm break-words whitespace-pre-wrap text-zinc-400">“{d.note}”</p>}
      <p className="mt-0.5 text-xs text-zinc-400">
        Raised {clubMomentLabel(new Date(d.raisedAt), now)}
        {d.event && ` · ${d.event}`}
      </p>

      {error && (
        <Notice kind="error" title="Couldn't accept the Dispute" onClose={() => setError(null)} className="mt-2">
          {error}
        </Notice>
      )}
      {duplicate && (
        <Notice kind="warning" title="Recorded already?" announce onClose={() => setDuplicate(null)} className="mt-2">
          {duplicate} If they played twice, accept it anyway. If it was recorded twice, leave this one to an Admin.
        </Notice>
      )}
      {d.canAccept ? (
        <div className="mt-2 flex items-center gap-3">
          <button type="button" disabled={busy} onClick={() => accept(duplicate !== null)} className={`${acceptButton} shrink-0`}>
            {busy ? "Accepting…" : duplicate ? "Accept anyway" : "Accept"}
          </button>
          <p className="text-xs text-zinc-400">Until midnight. After that, an Admin settles it.</p>
        </div>
      ) : (
        <p className="mt-0.5 text-xs text-zinc-400">
          {d.mine ? "Waiting to be settled." : "An Admin will settle it."} The Match keeps counting until then.
        </p>
      )}
    </li>
  );
}

const OUTCOME = {
  accepted: { label: "Accepted", colour: "border-emerald-500/60 bg-emerald-950/60 text-emerald-300" },
  adjusted: { label: "Adjusted", colour: "border-emerald-500/60 bg-emerald-950/60 text-emerald-300" },
  rejected: { label: "Rejected", colour: "border-zinc-600 bg-zinc-900/60 text-zinc-300" },
  expired: { label: "Expired", colour: "border-zinc-600 bg-zinc-900/60 text-zinc-300" },
} as const;

function SettledRow({ dispute: d, now }: { dispute: MySettledDispute; now: Date }) {
  const { label, colour } = OUTCOME[d.outcome];
  return (
    <li className="px-4 py-2.5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-zinc-200">
          {d.removed ? (
            <>An Admin removed the Match: {d.recorded}</>
          ) : d.outcome === "rejected" ? (
            <>The Match stays as recorded: {d.recorded}</>
          ) : d.outcome === "expired" ? (
            <>Nobody settled it in time, so the Match stays as recorded: {d.recorded}</>
          ) : (
            <>The Match is now: {d.correction ?? d.recorded}</>
          )}
        </p>
        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-xs font-bold ${colour}`}>{label}</span>
      </div>
      {d.outcome !== "accepted" && (
        <p className="mt-0.5 text-sm text-zinc-400">
          {d.mine ? "You" : d.raisedBy} proposed: {d.proposed}
        </p>
      )}
      <p className="mt-0.5 text-xs text-zinc-400">
        {d.mine ? "Raised by you" : `Raised by ${d.raisedBy}`}, {d.outcome === "expired" ? "expired" : "settled"} {clubMomentLabel(new Date(d.settledAt), now)}
        {d.event && ` · ${d.event}`}
      </p>
    </li>
  );
}
