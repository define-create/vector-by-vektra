"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { MAX_NAME_LENGTH } from "@/lib/names";
import { Button } from "@/components/Button";
import { Field } from "@/components/Field";

/**
 * "Start tracking your games" on the Start screen (#83, #96): someone who
 * found Vector on their own types a name and is in as a Guest, kept on this
 * phone, with no Club yet. Their first Match starts their Club.
 */
export default function StartTracking() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function start(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(body.error ?? (res.status === 429 ? "Too many tries. Wait a minute and try again." : "Something went wrong. Please try again."));
        return;
      }
      // The phone now holds the Guest's secret in a cookie: sign in with it.
      const result = await signIn("guest", { redirect: false });
      if (!result || result.error) {
        setError("Something went wrong. Please try again.");
        return;
      }
      router.push("/enter");
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={start} className="flex flex-col gap-3">
      <Field
        label="Nickname"
        help="Other Players see it on Matches and Leaderboards."
        placeholder="Your nickname"
        value={name}
        onChange={(e) => setName(e.target.value)}
        required
        maxLength={MAX_NAME_LENGTH}
        autoComplete="nickname"
        problem={error}
      />
      <Button kind="main" full type="submit" disabled={busy}>
        Start tracking your games
      </Button>
      <p className="text-center text-caption text-meta">
        No email needed. Add one later to keep your Account on every phone.
      </p>
    </form>
  );
}
