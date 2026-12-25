"use client";

// The Club (#85): its Members, whom its Admins can remove, merging it with
// another (#86), and closing or deleting it. Removing someone keeps their
// Matches; closing keeps the whole history but makes the Club read-only;
// deleting takes it off every screen.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ClubMergeSection } from "@/components/admin/ClubMergeSection";

interface ClubInfo {
  name: string;
  closed: boolean;
  /** Matches that aren't Void. */
  matches: number;
  mayDelete: boolean;
  /** Every Club but the Founders Club can be closed. */
  mayClose: boolean;
}

interface Member {
  playerId: string;
  displayName: string;
}

const FAILED = "Something went wrong. Please try again.";

const smallButton =
  "flex-none rounded-lg bg-zinc-700 px-3 py-2 text-sm font-medium text-zinc-100 transition-colors hover:bg-zinc-600 disabled:opacity-40";
const outlineButton =
  "rounded-lg border border-zinc-700 px-3 py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-40";
// As the Void confirmation on the Matches screen.
const dangerButton =
  "rounded-xl bg-rose-600 px-3 py-2 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-50";

async function read<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(FAILED);
  return (await res.json()) as T;
}

/** Sends a change; throws with the server's words when it's refused. */
async function change(url: string, method: string) {
  const res = await fetch(url, { method });
  const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
  if (!res.ok) throw new Error(data.message ?? data.error ?? FAILED);
}

export default function AdminClubPage() {
  const router = useRouter();
  const [club, setClub] = useState<ClubInfo | null>(null);
  const [members, setMembers] = useState<Member[] | null>(null);
  const [filter, setFilter] = useState("");
  /** The Member whose removal is being confirmed. */
  const [removing, setRemoving] = useState<Member | null>(null);
  /** Who was just removed, for the reminder about the join link. */
  const [removed, setRemoved] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"close" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const [info, list] = await Promise.all([
      read<ClubInfo>("/api/admin/club"),
      read<{ members: Member[] }>("/api/admin/club/members"),
    ]);
    setClub(info);
    setMembers(list.members);
  }

  useEffect(() => {
    load().catch(() => setError("The Club didn’t load. Reload the page to try again."));
  }, []);

  async function run(url: string, method: string, after: () => Promise<void> | void) {
    setBusy(true);
    setError(null);
    try {
      await change(url, method);
      await after();
    } catch (e) {
      setError(e instanceof TypeError ? FAILED : (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const remove = (m: Member) =>
    run(`/api/admin/club/members?${new URLSearchParams({ playerId: m.playerId })}`, "DELETE", async () => {
      setRemoving(null);
      setRemoved(m.displayName);
      await load();
    });

  const close = () =>
    run("/api/admin/club/close", "POST", async () => {
      setConfirm(null);
      await load();
      router.refresh();
    });

  const destroy = () =>
    run("/api/admin/club", "DELETE", () => {
      router.push("/command");
      router.refresh();
    });

  const shown = (members ?? []).filter((m) => m.displayName.toLowerCase().includes(filter.trim().toLowerCase()));

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-bold text-zinc-50">{club?.name || "The Club"}</h1>
        {club?.closed && <p className="mt-1 text-sm text-zinc-400">This Club is closed. Its history stays.</p>}
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-rose-900/30 px-4 py-3 text-rose-400">
          {error}
        </p>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold tracking-widest text-zinc-300 uppercase">
          Members{members ? ` (${members.length})` : ""}
        </h2>
        <p className="text-sm text-zinc-400">
          Someone you remove stops seeing the Club. Their Matches stay in its history.
        </p>
        {removed && (
          <p role="status" className="text-sm text-zinc-300">
            {removed} was removed. They can come back with the join link, so replace it if they shouldn&apos;t.
          </p>
        )}
        <input
          type="search"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Find a Member…"
          aria-label="Find a Member"
          autoComplete="off"
          className="w-full rounded-lg border border-zinc-600 bg-zinc-900 px-3 py-2 text-sm text-zinc-50 placeholder-zinc-500 focus:border-zinc-400 focus:outline-none"
        />
        <ul aria-label="Members" className="divide-y divide-zinc-800 rounded-xl border border-zinc-800">
          {members === null && !error && <li className="px-4 py-6 text-center text-sm text-zinc-500">Loading…</li>}
          {members !== null && shown.length === 0 && (
            <li className="px-4 py-6 text-center text-sm text-zinc-500">No Members found.</li>
          )}
          {shown.map((m) => (
            <li key={m.playerId} className="flex flex-col gap-2 px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <p className="truncate text-zinc-100">{m.displayName}</p>
                {removing?.playerId !== m.playerId && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setRemoving(m)}
                    aria-label={`Remove ${m.displayName}`}
                    className={smallButton}
                  >
                    Remove
                  </button>
                )}
              </div>
              {removing?.playerId === m.playerId && (
                <div className="flex gap-2">
                  <button type="button" onClick={() => setRemoving(null)} className={`flex-1 ${outlineButton}`}>
                    Cancel
                  </button>
                  <button type="button" disabled={busy} onClick={() => remove(m)} className={`flex-1 ${dangerButton}`}>
                    Remove {m.displayName}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>

      {club && !club.closed && <ClubMergeSection clubName={club.name} onChanged={load} />}

      {club && !club.closed && club.mayClose && (
        <section className="flex flex-col gap-2 rounded-xl border border-zinc-800 p-5">
          <h2 className="text-sm font-semibold tracking-widest text-zinc-300 uppercase">Close the Club</h2>
          <p className="text-sm text-zinc-400">
            For a group that has stopped playing. Its history stays, but nothing new can be recorded, and its Events,
            Rosters and roles can&apos;t change. This can&apos;t be undone here.
          </p>
          {confirm === "close" ? (
            <div className="flex gap-2">
              <button type="button" onClick={() => setConfirm(null)} className={`flex-1 ${outlineButton}`}>
                Cancel
              </button>
              <button type="button" disabled={busy} onClick={close} className={`flex-1 ${dangerButton}`}>
                Close {club.name}
              </button>
            </div>
          ) : (
            <button type="button" disabled={busy} onClick={() => setConfirm("close")} className={outlineButton}>
              Close the Club
            </button>
          )}
        </section>
      )}

      {club?.mayDelete && (
        <section className="flex flex-col gap-2 rounded-xl border border-zinc-800 p-5">
          <h2 className="text-sm font-semibold tracking-widest text-zinc-300 uppercase">Delete the Club</h2>
          <p className="text-sm text-zinc-400">
            {club.matches === 0
              ? "It has no Matches, so it can go. It leaves everyone’s list of Clubs."
              : `Only for abuse: its ${club.matches} ${club.matches === 1 ? "Match is" : "Matches are"} voided everywhere, and Ratings are recalculated.`}
          </p>
          {confirm === "delete" ? (
            <div className="flex gap-2">
              <button type="button" onClick={() => setConfirm(null)} className={`flex-1 ${outlineButton}`}>
                Cancel
              </button>
              <button type="button" disabled={busy} onClick={destroy} className={`flex-1 ${dangerButton}`}>
                Delete {club.name}
              </button>
            </div>
          ) : (
            <button type="button" disabled={busy} onClick={() => setConfirm("delete")} className={outlineButton}>
              Delete the Club
            </button>
          )}
        </section>
      )}
      {club && !club.mayDelete && club.matches > 0 && (
        <p className="text-sm text-zinc-500">A Club with Matches can&apos;t be deleted. Close it instead: its history stays.</p>
      )}
    </div>
  );
}
