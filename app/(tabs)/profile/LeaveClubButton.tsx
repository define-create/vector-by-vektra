"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const outline =
  "flex-1 rounded-xl border border-zinc-700 px-4 py-3 text-sm font-medium text-zinc-400 hover:border-zinc-500 hover:text-zinc-200 transition-colors disabled:opacity-50";

/**
 * Leaving the open Club (#85), asked first. The Club leaves the switcher;
 * the Account's Matches stay in its history, and the join link brings it
 * back. The Club's last Admin is told to make someone else an Admin first.
 */
export function LeaveClubButton({ clubId, clubName }: { clubId: string; clubName: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function leave() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/account/leave-club", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clubId }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Something went wrong. Please try again.");
        return;
      }
      router.push("/command");
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!confirming) {
    return (
      <button type="button" onClick={() => setConfirming(true)} className={`w-full ${outline}`}>
        Leave {clubName}
      </button>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-zinc-400">
        Leave {clubName}? Your Matches stay in its history. You can come back only with its join link.
      </p>
      {error && (
        <p role="alert" className="text-sm text-rose-400">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="button" onClick={() => setConfirming(false)} className={outline}>
          Cancel
        </button>
        <button type="button" disabled={busy} onClick={leave} className={outline}>
          Leave
        </button>
      </div>
    </div>
  );
}
