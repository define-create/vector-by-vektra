"use client";

// Admins and Scorekeepers (#40, #77): roles in the Club, given and removed by
// its Admins. An Admin runs the Club; a Scorekeeper may record Matches they
// didn't play in. Until the open Club exists, the Club is the Founders Club.

import { useEffect, useState } from "react";
import { CLUB_TIME_ZONE } from "@/lib/time/club-day";
import type { ClubRoleKind as Role } from "@/lib/services/club-roles";

interface Holder {
  id: string;
  displayName: string;
  handle: string;
  since: string;
  grantedBy: string | null;
  /** Scorekeepers only: Matches recorded in the last 30 days. */
  recentMatches?: number;
}

interface Lists {
  admins: Holder[];
  scorekeepers: Holder[];
}

interface FoundAccount {
  id: string;
  displayName: string;
  handle: string;
  /** Null for a Guest, whose address is only a placeholder (#60). */
  email: string | null;
  /** A Guest can't hold a role until it adds an email. */
  isGuest: boolean;
  isAdmin: boolean;
  isScorekeeper: boolean;
}

const FAILED = "Something went wrong. Please try again.";
const ROLE_NAME: Record<Role, string> = { admin: "Admin", scorekeeper: "Scorekeeper" };

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: CLUB_TIME_ZONE,
  });

/** Reads or changes the roles. Every reply is the lists as they now are. */
async function send(url: string, init?: RequestInit): Promise<Lists> {
  const res = await fetch(url, init);
  const data = (await res.json().catch(() => ({}))) as Partial<Lists> & { error?: string };
  if (!res.ok || !data.admins || !data.scorekeepers) throw new Error(data.error ?? FAILED);
  return { admins: data.admins, scorekeepers: data.scorekeepers };
}

const smallButton =
  "flex-none rounded-lg bg-zinc-700 px-3 py-2 text-sm font-medium text-zinc-100 transition-colors hover:bg-zinc-600 disabled:opacity-40";

export default function AdminRolesPage() {
  const [lists, setLists] = useState<Lists | null>(null);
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
      setLists(await send(url, init));
      return true;
    } catch (e) {
      setError(e instanceof TypeError ? FAILED : (e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    send("/api/admin/roles")
      .then(setLists)
      .catch(() => setError("The Admins and Scorekeepers didn’t load. Reload the page to try again."));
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

  async function give(userId: string, role: Role) {
    const done = await run("/api/admin/roles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, role }),
    });
    if (!done) return;
    setQuery("");
    setFound(null);
  }

  const remove = (userId: string, role: Role) =>
    run(`/api/admin/roles?${new URLSearchParams({ userId, role })}`, { method: "DELETE" });

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-bold text-zinc-50">Admins and Scorekeepers</h1>
        <p className="mt-1 text-sm text-zinc-400">
          An Admin runs the Club and doesn&apos;t have to play in it. A Scorekeeper can record Matches they didn&apos;t
          play in, and those Matches count straight away; Admins can always do this. The Club always keeps at least
          one Admin.
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-rose-900/30 px-4 py-3 text-rose-400">
          {error}
        </p>
      )}

      <div className="flex flex-col gap-3 rounded-xl border border-zinc-800 p-5">
        <label htmlFor="account-search" className="text-sm font-semibold tracking-widest text-zinc-300 uppercase">
          Add an Admin or Scorekeeper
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
                <div className="flex flex-none items-center gap-2">
                  {a.isGuest && <span className="text-sm text-zinc-400">A Guest needs to add an email first</span>}
                  {(a.isAdmin || a.isScorekeeper) && (
                    <span className="text-sm text-zinc-400">{a.isAdmin ? "Admin" : "Scorekeeper"}</span>
                  )}
                  {!a.isGuest && !a.isAdmin && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => give(a.id, "admin")}
                      aria-label={`Make ${a.displayName} an Admin`}
                      className={smallButton}
                    >
                      Admin
                    </button>
                  )}
                  {!a.isGuest && !a.isAdmin && !a.isScorekeeper && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => give(a.id, "scorekeeper")}
                      aria-label={`Make ${a.displayName} a Scorekeeper`}
                      className={smallButton}
                    >
                      Scorekeeper
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <RoleList
        role="admin"
        title="Admins"
        holders={lists?.admins ?? null}
        failed={error !== null}
        empty="No Admins."
        busy={busy}
        onRemove={remove}
      />
      <RoleList
        role="scorekeeper"
        title="Scorekeepers"
        holders={lists?.scorekeepers ?? null}
        failed={error !== null}
        empty="No Scorekeepers yet."
        busy={busy}
        onRemove={remove}
      />
    </div>
  );
}

function RoleList({
  role,
  title,
  holders,
  failed,
  empty,
  busy,
  onRemove,
}: {
  role: Role;
  title: string;
  /** Null until loaded. */
  holders: Holder[] | null;
  failed: boolean;
  empty: string;
  busy: boolean;
  onRemove: (userId: string, role: Role) => void;
}) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold tracking-widest text-zinc-300 uppercase">{title}</h2>
      <ul aria-label={title} className="divide-y divide-zinc-800 rounded-xl border border-zinc-800">
        {holders === null && !failed && <li className="px-4 py-6 text-center text-sm text-zinc-500">Loading…</li>}
        {holders?.length === 0 && <li className="px-4 py-6 text-center text-sm text-zinc-500">{empty}</li>}
        {holders?.map((h) => (
          <li key={h.id} className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="truncate text-zinc-100">
                {h.displayName} <span className="text-sm text-zinc-400">@{h.handle}</span>
              </p>
              {h.recentMatches !== undefined && (
                <p className="text-sm text-zinc-300">
                  {h.recentMatches} {h.recentMatches === 1 ? "Match" : "Matches"} in the last 30 days
                </p>
              )}
              <p className="text-sm text-zinc-400">
                Since {day(h.since)}
                {h.grantedBy && `, added by ${h.grantedBy}`}
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => onRemove(h.id, role)}
              aria-label={`Remove ${h.displayName} as ${ROLE_NAME[role]}`}
              className="flex-none rounded-lg border border-rose-800 px-3 py-2 text-sm text-rose-400 hover:bg-rose-900/30 disabled:opacity-40"
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
