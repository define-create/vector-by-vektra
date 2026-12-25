"use client";

import { useState } from "react";

/**
 * "Start your club, coming soon" on the signed-out screen (#76): an organizer
 * elsewhere leaves their email to hear when starting a Club is ready.
 */
export default function WaitlistForm() {
  const [email, setEmail] = useState("");
  const [thanks, setThanks] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSending(true);
    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const body = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
      if (res.ok) setThanks(body.message ?? "Thanks.");
      else setError(body.error ?? (res.status === 429 ? "Too many tries. Wait a minute and try again." : "Something went wrong. Please try again."));
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <section aria-labelledby="waitlist-heading" className="mt-8 border-t border-zinc-800 pt-6">
      <h2 id="waitlist-heading" className="text-base font-medium text-zinc-200">
        Start your club, coming soon
      </h2>
      {thanks ? (
        <p className="mt-2 text-sm text-green-400">{thanks}</p>
      ) : (
        <>
          <p className="mt-1 text-sm text-zinc-500">
            Run a group somewhere else? Leave your email and we&apos;ll tell you when you can start your own Club.
          </p>
          <form onSubmit={submit} className="mt-3 flex gap-2">
            <input
              type="email"
              required
              autoComplete="email"
              aria-label="Email for the waitlist"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="min-w-0 flex-1 bg-zinc-900 border border-zinc-800 rounded-lg px-4 py-3 text-base outline-none focus:border-zinc-600 placeholder:text-zinc-600"
            />
            <button
              type="submit"
              disabled={sending}
              className="shrink-0 rounded-lg border border-zinc-700 px-4 py-3 text-base font-medium text-zinc-200 disabled:opacity-50"
            >
              Tell me
            </button>
          </form>
          {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
        </>
      )}
    </section>
  );
}
