"use client";

// Honours (#90): an Admin gives a Member of the open Club an Honour, with a
// name and an optional description. It shows next to their name on this
// Club's Leaderboards and Podiums until an Admin takes it back.

import { useCallback, useEffect, useState } from "react";
import { clubDateLabel } from "@/lib/time/club-day";
import { HONOUR_DESCRIPTION_MAX, HONOUR_NAME_MAX, type GivenHonour } from "@/lib/services/honours";

interface Member {
  id: string;
  displayName: string;
}

const FAILED = "That didn’t work. Please try again.";

const quietButton =
  "rounded-lg bg-zinc-800 px-4 py-2 text-sm font-medium text-zinc-100 transition-colors hover:bg-zinc-700 disabled:opacity-40";
const field =
  "w-full rounded-lg border border-zinc-600 bg-zinc-900 px-3 py-2 text-sm text-zinc-50 placeholder-zinc-500 focus:border-zinc-400 focus:outline-none";

export default function AdminHonoursPage() {
  const [members, setMembers] = useState<Member[]>([]);
  const [honours, setHonours] = useState<GivenHonour[] | null>(null);
  const [playerId, setPlayerId] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [now] = useState(() => new Date());

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/honours");
      const data = (await res.json()) as { members?: Member[]; honours?: GivenHonour[] };
      if (!res.ok || !data.honours) throw new Error();
      setMembers(data.members ?? []);
      setHonours(data.honours);
    } catch {
      setError("The Honours didn’t load. Reload the page to try again.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  /** Sends a change; on success says what happened and reloads the list. */
  async function change(url: string, body: unknown, message: string): Promise<boolean> {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      if (res.ok) {
        setDone(message);
        await load();
        return true;
      }
      setError(data.message ?? data.error ?? FAILED);
    } catch {
      setError(FAILED);
    } finally {
      setBusy(false);
    }
    return false;
  }

  async function give() {
    const member = members.find((m) => m.id === playerId);
    if (!member) return;
    const honour = name.trim();
    const body = { playerId, name: honour, ...(description.trim() ? { description: description.trim() } : {}) };
    if (await change("/api/admin/honours", body, `${member.displayName} was given ${honour}.`)) {
      setName("");
      setDescription("");
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-zinc-50">Honours</h1>
        <p className="mt-1 text-sm text-zinc-400">
          Give a Member an Honour. It shows next to their name on this Club&apos;s Leaderboards and Podiums, until you
          take it back.
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-rose-900/30 px-4 py-3 text-rose-400">
          {error}
        </p>
      )}
      {done && (
        <p role="status" className="rounded-lg bg-emerald-900/30 px-4 py-3 text-emerald-400">
          {done}
        </p>
      )}

      <section className="flex flex-col gap-3 rounded-xl border border-zinc-800 p-4">
        <label className="flex flex-col gap-1 text-sm text-zinc-300">
          Member
          <select value={playerId} onChange={(e) => setPlayerId(e.target.value)} className={field}>
            <option value="">Choose a Member…</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.displayName}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm text-zinc-300">
          Honour
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={HONOUR_NAME_MAX}
            placeholder="Most improved"
            autoComplete="off"
            className={field}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm text-zinc-300">
          Description (optional)
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={HONOUR_DESCRIPTION_MAX}
            placeholder="Autumn ladder, 2026"
            autoComplete="off"
            className={field}
          />
        </label>
        <button type="button" disabled={busy || !playerId || !name.trim()} onClick={() => void give()} className={`${quietButton} self-start`}>
          Give Honour
        </button>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold tracking-widest text-zinc-300 uppercase">Honours given</h2>
        <ul aria-label="Honours given" className="divide-y divide-zinc-800 rounded-xl border border-zinc-800">
          {honours === null && !error && <li className="px-4 py-6 text-center text-sm text-zinc-500">Loading…</li>}
          {honours?.length === 0 && (
            <li className="px-4 py-6 text-center text-sm text-zinc-500">No Honours given in this Club yet.</li>
          )}
          {honours?.map((h) => (
            <li key={h.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-zinc-100">{h.name}</p>
                <p className="truncate text-sm text-zinc-400">{h.playerName}</p>
                {h.description && <p className="text-sm text-zinc-500">{h.description}</p>}
                <p className="text-xs text-zinc-500">{clubDateLabel(new Date(h.givenAt), now)}</p>
              </div>
              <button
                type="button"
                disabled={busy}
                aria-label={`Take back ${h.name} from ${h.playerName}`}
                onClick={() => void change(`/api/admin/honours/${h.id}`, { action: "take_back" }, `${h.name} was taken back from ${h.playerName}.`)}
                className={`${quietButton} shrink-0`}
              >
                Take back
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
