"use client";

// Club merge (#86), on the Club screen: merge this Club into another (B into
// A), ask the other Club's Admins to accept, or answer a Club that asks to
// merge into this one. A Club merge can't be undone, so its confirmation says
// so and shows what will move.

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

interface Moves {
  matches: number;
  events: number;
  members: number;
  roles: number;
  reviews: number;
}

interface Waiting {
  id: string;
  club: { id: string; name: string };
  requestedBy: string;
}

interface MergeState {
  emailNeeded: boolean;
  asked: Waiting | null;
  incoming: (Waiting & { moves: Moves })[];
  directTargets: { id: string; name: string }[];
}

interface Preview {
  into: { id: string; name: string };
  moves: Moves;
  /** Merged at once; otherwise the other Club's Admins are asked. */
  direct: boolean;
}

const FAILED = "Something went wrong. Please try again.";

const smallButton =
  "flex-none rounded-lg bg-zinc-700 px-3 py-2 text-sm font-medium text-zinc-100 transition-colors hover:bg-zinc-600 disabled:opacity-40";
const outlineButton =
  "rounded-lg border border-zinc-700 px-3 py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-40";
const dangerButton =
  "rounded-xl bg-rose-600 px-3 py-2 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-50";

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "4 Matches, 1 Event, 6 Members and 2 roles", leaving out what there's none of. */
export function movesText(m: Moves): string {
  const parts = [
    m.matches && count(m.matches, "Match", "Matches"),
    m.events && count(m.events, "Event", "Events"),
    m.members && count(m.members, "Member", "Members"),
    m.roles && count(m.roles, "role", "roles"),
    m.reviews && count(m.reviews, "merge review request", "merge review requests"),
  ].filter((p): p is string => Boolean(p));
  if (parts.length === 0) return "nothing yet";
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/** Sends a change; answers the reply, or throws with the server's words. */
async function send<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string; message?: string };
  if (!res.ok) throw new Error(data.message ?? data.error ?? FAILED);
  return data;
}

export function ClubMergeSection({ clubName, onChanged }: { clubName: string; onChanged: () => Promise<void> | void }) {
  const router = useRouter();
  const [state, setState] = useState<MergeState | null>(null);
  const [link, setLink] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  /** What the preview was asked for, sent again to make the Club merge. */
  const [target, setTarget] = useState<{ link: string } | { clubId: string } | null>(null);
  /** The incoming request whose acceptance is being confirmed. */
  const [accepting, setAccepting] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const res = await fetch("/api/admin/club/merge");
    if (!res.ok) throw new Error(FAILED);
    setState((await res.json()) as MergeState);
  }

  useEffect(() => {
    load().catch(() => setError("Club merges didn’t load. Reload the page to try again."));
  }, []);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(e instanceof TypeError ? FAILED : (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const check = (to: { link: string } | { clubId: string }) =>
    run(async () => {
      setNotice(null);
      setPreview(await send<Preview>("/api/admin/club/merge", { ...to, preview: true }));
      setTarget(to);
    });

  const cancel = () => {
    setPreview(null);
    setTarget(null);
  };

  const go = () =>
    run(async () => {
      if (!target || !preview) return;
      const { outcome } = await send<{ outcome: string }>("/api/admin/club/merge", target);
      if (outcome === "merged") {
        // This Club is gone: its Admin is now in the other one.
        router.push("/command");
        router.refresh();
        return;
      }
      setNotice(`${preview.into.name}’s Admins were asked. Nothing moves until one of them accepts.`);
      cancel();
      setLink("");
      await load();
    });

  const answer = (id: string, action: "accept" | "decline" | "withdraw") =>
    run(async () => {
      const { outcome } = await send<{ outcome: string }>(`/api/admin/club/merge/${id}`, { action });
      setAccepting(null);
      setNotice(outcome === "merged" ? "Club merge done. Everything has moved into this Club." : null);
      await load();
      if (outcome === "merged") {
        await onChanged();
        router.refresh();
      }
    });

  if (!state) {
    return error ? (
      <p role="alert" className="text-sm text-rose-400">
        {error}
      </p>
    ) : null;
  }

  return (
    <section aria-label="Club merge" className="flex flex-col gap-3 rounded-xl border border-zinc-800 p-5">
      <h2 className="text-sm font-semibold tracking-widest text-zinc-300 uppercase">Club merge</h2>

      {error && (
        <p role="alert" className="rounded-lg bg-rose-900/30 px-4 py-3 text-rose-400">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm text-zinc-300">
          {notice}
        </p>
      )}

      {state.incoming.map((r) => (
        <div key={r.id} className="flex flex-col gap-2 rounded-lg bg-zinc-900 p-4">
          <p className="text-zinc-100">
            {r.club.name} asks to merge into {clubName}.
          </p>
          <p className="text-sm text-zinc-400">
            Asked by {r.requestedBy}. Moving here: {movesText(r.moves)}.
          </p>
          {accepting === r.id ? (
            <>
              <p className="text-sm text-zinc-300">
                {clubName} keeps its name and join link. {r.club.name} leaves everyone&apos;s list of Clubs. This
                can&apos;t be undone.
              </p>
              <div className="flex gap-2">
                <button type="button" onClick={() => setAccepting(null)} className={`flex-1 ${outlineButton}`}>
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy || state.emailNeeded}
                  onClick={() => answer(r.id, "accept")}
                  className={`flex-1 ${dangerButton}`}
                >
                  Merge {r.club.name} into {clubName}
                </button>
              </div>
            </>
          ) : (
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => answer(r.id, "decline")}
                className={`flex-1 ${outlineButton}`}
              >
                Decline
              </button>
              <button
                type="button"
                disabled={busy || state.emailNeeded}
                onClick={() => setAccepting(r.id)}
                className={`flex-1 ${smallButton}`}
              >
                Accept
              </button>
            </div>
          )}
        </div>
      ))}

      {state.emailNeeded ? (
        <p className="text-sm text-zinc-400">
          A Club merge needs an email.{" "}
          <Link href="/profile" className="text-zinc-200 underline">
            Add yours on your Profile
          </Link>
          .
        </p>
      ) : state.asked ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-zinc-300">
            Waiting for {state.asked.club.name}&apos;s Admins to accept merging {clubName} into it.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => answer(state.asked!.id, "withdraw")}
            className={outlineButton}
          >
            Withdraw the request
          </button>
        </div>
      ) : preview ? (
        <div className="flex flex-col gap-2">
          <p className="text-zinc-100">
            Merge {clubName} into {preview.into.name}?
          </p>
          <p className="text-sm text-zinc-400">
            Moving: {movesText(preview.moves)}. {preview.into.name} keeps its name and join link; {clubName}&apos;s old
            link joins it until that link is replaced. Ratings don&apos;t change.
          </p>
          <p className="text-sm text-zinc-300">
            {preview.direct
              ? "This can’t be undone."
              : `${preview.into.name}’s Admins are asked to accept. Nothing moves until one of them does, and then it can’t be undone.`}
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={cancel} className={`flex-1 ${outlineButton}`}>
              Cancel
            </button>
            <button type="button" disabled={busy} onClick={go} className={`flex-1 ${preview.direct ? dangerButton : smallButton}`}>
              {preview.direct ? `Merge into ${preview.into.name}` : `Ask ${preview.into.name}’s Admins`}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-zinc-400">
            For one group that ended up in two Clubs. This Club&apos;s Matches, Members and Events move into the other
            Club, which keeps its name and link.
          </p>
          {state.directTargets.map((c) => (
            <button key={c.id} type="button" disabled={busy} onClick={() => check({ clubId: c.id })} className={outlineButton}>
              Merge into {c.name}
            </button>
          ))}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (link.trim()) check({ link });
            }}
          >
            <input
              type="text"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="The other Club’s join link"
              aria-label="The other Club’s join link"
              autoComplete="off"
              className="min-w-0 flex-1 rounded-lg border border-zinc-600 bg-zinc-900 px-3 py-2 text-sm text-zinc-50 placeholder-zinc-500 focus:border-zinc-400 focus:outline-none"
            />
            <button type="submit" disabled={busy || !link.trim()} className={smallButton}>
              Continue
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
