"use client";

import { useEffect, useState } from "react";
import { CLUB_TIME_ZONE } from "@/lib/time/club-day";

interface Scorekeeper {
  id: string;
  displayName: string;
  handle: string;
  since: string;
  grantedBy: string | null;
  recentMatches: number;
}

interface FoundAccount {
  id: string;
  displayName: string;
  handle: string;
  /** Null for a Guest, whose address is only a placeholder (#60). */
  email: string | null;
  isAdmin: boolean;
  canRecordForOthers: boolean;
}

const FAILED = "Something went wrong. Please try again.";

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: CLUB_TIME_ZONE,
  });

/** Reads or changes the list. Every reply is the list as it now is. */
async function send(url: string, init?: RequestInit): Promise<Scorekeeper[]> {
  const res = await fetch(url, init);
  const data = (await res.json().catch(() => ({}))) as { scorekeepers?: Scorekeeper[]; error?: string };
  if (!res.ok || !data.scorekeepers) throw new Error(data.error ?? FAILED);
  return data.scorekeepers;
}

export default function AdminScorekeepersPage() {
  const [scorekeepers, setScorekeepers] = useState<Scorekeeper[] | null>(null);
  const [query, setQuery] = useState("");
  /** The last search that answered, and what it was for. */
  const [found, setFound] = useState<{ q: string; accounts: FoundAccount[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const q = query.trim();

  async function run(url: string, init?: RequestInit) {
    setBusy(true);
    setError(null);
    try {
      setScorekeepers(await send(url, init));
      return true;
    } catch (e) {
      setError(e instanceof TypeError ? FAILED : (e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    send("/api/admin/scorekeepers")
      .then(setScorekeepers)
      .catch(() => setError("The Scorekeepers didn’t load. Reload the page to try again."));
  }, []);

  useEffect(() => {
    if (!q) return;
    let stale = false;
    const t = setTimeout(() => {
      fetch(`/api/admin/users?${new URLSearchParams({ q })}`)
        .then((r) => r.json())
        .then((data: { users?: FoundAccount[] }) => {
          if (!stale) setFound({ q, accounts: data.users ?? [] });
        })
        .catch(() => {
          if (!stale) setError(FAILED);
        });
    }, 300);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [q]);

  async function allow(userId: string) {
    const done = await run("/api/admin/scorekeepers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId }),
    });
    if (!done) return;
    setQuery("");
    setFound(null);
  }

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-bold text-zinc-50">Scorekeepers</h1>
        <p className="mt-1 text-sm text-zinc-400">
          A Scorekeeper can record Matches they didn&apos;t play in. Those Matches count straight away. Admins can
          always do this.
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-rose-900/30 px-4 py-3 text-rose-400">
          {error}
        </p>
      )}

      <div className="flex flex-col gap-3 rounded-xl border border-zinc-800 p-5">
        <label htmlFor="account-search" className="text-sm font-semibold tracking-widest text-zinc-300 uppercase">
          Add a Scorekeeper
        </label>
        <input
          id="account-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name, handle or email…"
          autoComplete="off"
          className="w-full rounded-lg border border-zinc-600 bg-zinc-900 px-3 py-2 text-sm text-zinc-50 placeholder-zinc-500 focus:border-zinc-400 focus:outline-none"
        />
        {q && found?.q === q && (
          <ul className="divide-y divide-zinc-800">
            {found.accounts.length === 0 && (
              <li className="py-3 text-sm text-zinc-500">No Account found. They need to have signed up first.</li>
            )}
            {found.accounts.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-zinc-100">{a.displayName}</p>
                  <p className="truncate text-sm text-zinc-400">
                    @{a.handle} · {a.email ?? "Guest"}
                  </p>
                </div>
                {a.canRecordForOthers ? (
                  <span className="flex-none text-sm text-zinc-400">{a.isAdmin ? "Admin" : "Scorekeeper"}</span>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => allow(a.id)}
                    aria-label={`Make ${a.displayName} a Scorekeeper`}
                    className="flex-none rounded-lg bg-zinc-700 px-4 py-2 text-sm font-medium text-zinc-100 transition-colors hover:bg-zinc-600 disabled:opacity-40"
                  >
                    Add
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <ul aria-label="Scorekeepers" className="divide-y divide-zinc-800 rounded-xl border border-zinc-800">
        {scorekeepers === null && !error && <li className="px-4 py-6 text-center text-sm text-zinc-500">Loading…</li>}
        {scorekeepers?.length === 0 && (
          <li className="px-4 py-6 text-center text-sm text-zinc-500">No Scorekeepers yet.</li>
        )}
        {scorekeepers?.map((s) => (
          <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="truncate text-zinc-100">
                {s.displayName} <span className="text-sm text-zinc-400">@{s.handle}</span>
              </p>
              <p className="text-sm text-zinc-300">
                {s.recentMatches} {s.recentMatches === 1 ? "Match" : "Matches"} in the last 30 days
              </p>
              <p className="text-sm text-zinc-400">
                Since {day(s.since)}
                {s.grantedBy && `, added by ${s.grantedBy}`}
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => run(`/api/admin/scorekeepers?${new URLSearchParams({ userId: s.id })}`, { method: "DELETE" })}
              aria-label={`Remove ${s.displayName}`}
              className="flex-none rounded-lg border border-rose-800 px-3 py-2 text-sm text-rose-400 hover:bg-rose-900/30 disabled:opacity-40"
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
