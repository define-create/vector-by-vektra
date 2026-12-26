"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { MAX_NAME_LENGTH } from "@/lib/names";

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
      <label className="text-sm text-zinc-300">
        What&apos;s your nickname (visible to others)?
        <input
          placeholder="Your nickname"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={MAX_NAME_LENGTH}
          autoComplete="name"
          className="mt-2 w-full bg-zinc-900 border border-zinc-800 rounded-lg px-4 py-3 text-base text-zinc-50 outline-none focus:border-zinc-600 placeholder:text-zinc-600"
        />
      </label>
      <button
        type="submit"
        disabled={busy}
        className="w-full bg-zinc-100 text-zinc-900 rounded-lg px-4 py-3.5 text-base font-semibold disabled:opacity-50"
      >
        Start tracking your games
      </button>
      {error && <p className="text-sm text-red-400">{error}</p>}
      <p className="text-center text-sm text-zinc-400">
        No email needed. Add one later to keep your Account on every phone.
      </p>
    </form>
  );
}
