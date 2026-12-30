"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/Button";
import { Notice } from "@/components/Notice";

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
      <Button kind="secondary" full onClick={() => setConfirming(true)}>
        Leave {clubName}
      </Button>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-zinc-400">
        Leave {clubName}? Your Matches stay in its history. You can come back only with its join link.
      </p>
      {error && (
        <Notice kind="error" title={`Couldn't leave ${clubName}`} onClose={() => setError(null)}>
          {error}
        </Notice>
      )}
      <div className="flex gap-2">
        <Button kind="secondary" onClick={() => setConfirming(false)} className="flex-1">
          Cancel
        </Button>
        <Button kind="destructive" disabled={busy} onClick={leave} className="flex-1">
          Leave
        </Button>
      </div>
    </div>
  );
}
