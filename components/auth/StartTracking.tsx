"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { MAX_NAME_LENGTH } from "@/lib/names";

/**
 * "Start tracking your games" on the signed-out screen (#83): someone who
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
    <section aria-labelledby="start-heading" className="mt-8 border-t border-zinc-800 pt-6">
      <h2 id="start-heading" className="text-base font-medium text-zinc-200">
        Start tracking your games
      </h2>
      <p className="mt-1 text-sm text-zinc-500">Type your name and record your first Match.</p>
      <form onSubmit={start} className="mt-3 flex gap-2">
        <input
          aria-label="Your name"
          placeholder="Your name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={MAX_NAME_LENGTH}
          autoComplete="name"
          className="min-w-0 flex-1 bg-zinc-900 border border-zinc-800 rounded-lg px-4 py-3 text-base outline-none focus:border-zinc-600 placeholder:text-zinc-600"
        />
        <button
          type="submit"
          disabled={busy}
          className="shrink-0 rounded-lg border border-zinc-700 px-4 py-3 text-base font-medium text-zinc-200 disabled:opacity-50"
        >
          Start
        </button>
      </form>
      {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
    </section>
  );
}
