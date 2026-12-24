"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

interface Props {
  token: string;
  /** What pressing it does: claim the profile, or add its Matches to yours (#68). */
  label: string;
}

/**
 * Opens the Invite for whoever is signed in. Claiming goes straight Home; a
 * merge, or a merge an Admin will check first, is said on the spot (#68).
 */
export default function InviteClaimButton({ token, label }: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function handleClaim() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/invite/${token}/claim`, { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to claim profile. Please try again.");
        return;
      }
      // Clear pending invite token from localStorage
      if (typeof window !== "undefined") {
        localStorage.removeItem("pendingInviteToken");
      }
      if (data.message) setDone(data.message);
      else router.push("/command");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (done) {
    return (
      <div className="flex flex-col gap-3">
        <p role="status" className="rounded-xl border border-zinc-800 bg-[#111113] px-4 py-4 text-sm text-zinc-200 leading-relaxed">
          {done}
        </p>
        <Link
          href="/command"
          className="block w-full text-center bg-zinc-50 text-zinc-900 font-semibold text-sm py-4 rounded-xl hover:bg-white transition-colors"
        >
          Go to Home →
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={handleClaim}
        disabled={loading}
        className="w-full bg-zinc-50 text-zinc-900 font-semibold text-sm py-4 rounded-xl hover:bg-white transition-colors disabled:opacity-60"
      >
        {loading ? "Working…" : label}
      </button>
      {error && <p className="text-xs text-red-400 text-center">{error}</p>}
    </div>
  );
}
