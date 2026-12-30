"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { Button, ButtonLink } from "@/components/Button";
import { Notice } from "@/components/Notice";

interface Props {
  token: string;
  /** What pressing it does: Claim the Player, or add its Matches to yours (#68). */
  label: string;
}

/**
 * Opens the Invite. A newcomer becomes a Guest who owns the Player (#67) and
 * is signed in as it. Claiming goes straight Home; a merge, or a merge an
 * Admin will check first, is said on the spot (#68).
 */
export default function InviteClaimButton({ token, label }: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** What happened once it worked: its Matches merged, or an Admin to check first (#68). */
  const [done, setDone] = useState<{ merged: boolean; message: string } | null>(null);

  async function handleClaim() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/invite/${token}/claim`, { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string; outcome?: string };
      if (!res.ok) {
        setError(data.error ?? "That didn't work. Please try again.");
        return;
      }
      // Clear pending invite token from localStorage
      if (typeof window !== "undefined") {
        localStorage.removeItem("pendingInviteToken");
      }
      if (data.outcome === "guest") {
        // The phone now holds the new Guest's secret in a cookie. If signing
        // in with it fails here, Home signs it in again on the way.
        await signIn("guest", { redirect: false });
        router.push("/command");
        router.refresh();
        return;
      }
      if (data.message) setDone({ merged: data.outcome === "merged", message: data.message });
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
        {done.merged ? (
          <Notice kind="done" title="Matches added" stays>
            {done.message}
          </Notice>
        ) : (
          <Notice kind="info" title="An Admin will check first" announce stays>
            {done.message}
          </Notice>
        )}
        <ButtonLink kind="main" full href="/command">
          Go to Home →
        </ButtonLink>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <Button kind="main" full onClick={handleClaim} disabled={loading}>
        {loading ? "Working…" : label}
      </Button>
      {error && (
        <Notice kind="error" title="Couldn't use this Invite" onClose={() => setError(null)}>
          {error}
        </Notice>
      )}
    </div>
  );
}
