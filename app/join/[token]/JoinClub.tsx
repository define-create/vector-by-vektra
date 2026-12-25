"use client";

// Joining a Club from its link (#59, #60). A newcomer types only a name and
// is in as a Guest, kept on this device. Someone signed in joins with a tap.
// If a Member already has the name, the newcomer is asked "Is this you?"
// first (#61), and "I'm a different <name>" carries on.

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { MAX_NAME_LENGTH } from "@/lib/names";
import type { NameMatches } from "@/lib/services/joining";

interface Props {
  token: string;
  clubName: string;
  signedIn: boolean;
}

/** Who in the Club already has the typed name (#61). */
interface NameMatch {
  name: string;
  found: NameMatches;
}

const primary =
  "w-full bg-zinc-100 text-zinc-900 rounded-lg px-4 py-3 text-base font-medium disabled:opacity-50";

export default function JoinClub({ token, clubName, signedIn }: Props) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [nameMatch, setNameMatch] = useState<NameMatch | null>(null);
  const signInHref = `/sign-in?next=${encodeURIComponent(`/join/${token}`)}`;

  async function join(e?: React.FormEvent, differentPerson = false) {
    e?.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(signedIn ? { token } : differentPerson ? { token, name, differentPerson } : { token, name }),
      });
      const data = (await res.json().catch(() => ({}))) as { status?: string; error?: string } & Partial<NameMatch>;
      if (res.status === 429) {
        setError("Too many tries. Wait a minute and try again.");
        return;
      }
      if (!res.ok) {
        setError(data.error ?? "Something went wrong. Please try again.");
        return;
      }
      if (data.status === "name_match" && data.name && data.found) {
        setNameMatch({ name: data.name, found: data.found });
        return;
      }
      if (data.status === "guest") {
        // The device now holds the Guest's secret in a cookie: sign in with it.
        const result = await signIn("guest", { redirect: false });
        if (!result || result.error) {
          setError("Something went wrong. Please try again.");
          return;
        }
      }
      // An Account with no Player yet sees how to get one first; its Player then
      // joins the Club (until Club mode, everyone is in the Founders Club).
      router.push(data.status === "no_player" ? "/setup" : "/command");
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (signedIn) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold">{clubName}</h1>
        {error && <p className="text-red-400 text-sm">{error}</p>}
        <button type="button" onClick={() => join()} disabled={busy} className={primary}>
          {busy ? "Joining…" : `Join ${clubName}`}
        </button>
      </div>
    );
  }

  if (nameMatch) {
    const { found } = nameMatch;
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold">Is this you?</h1>
        <p className="text-base text-zinc-400">
          Someone in {clubName} is already called {nameMatch.name}.
        </p>
        {found.account && (
          <Link href={signInHref} className={`block text-center ${primary}`}>
            Sign in with your email
          </Link>
        )}
        {found.unclaimed && (
          <p className="text-base text-zinc-400">If that&apos;s you, ask a member or Admin for your Invite.</p>
        )}
        {found.guest && (
          <p className="text-base text-zinc-400">
            If you joined as a Guest on another phone, ask an Admin to reconnect you.
          </p>
        )}
        {error && <p className="text-red-400 text-sm">{error}</p>}
        <button
          type="button"
          onClick={() => join(undefined, true)}
          disabled={busy}
          className="w-full rounded-lg border border-zinc-700 px-4 py-3 text-base font-medium text-zinc-100 hover:border-zinc-500 disabled:opacity-50"
        >
          {busy ? "Joining…" : `I'm a different ${nameMatch.name}`}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={join} className="space-y-3">
      <h1 className="text-2xl font-semibold">Join {clubName}</h1>
      <p className="text-base text-zinc-500">Type your name and you&apos;re in.</p>
      <input
        aria-label="Your name"
        placeholder="Your name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        required
        maxLength={MAX_NAME_LENGTH}
        autoComplete="name"
        autoFocus
        className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-4 py-3 text-base outline-none focus:border-zinc-600 placeholder:text-zinc-600"
      />
      {error && <p className="text-red-400 text-sm">{error}</p>}
      <button type="submit" disabled={busy} className={primary}>
        {busy ? "Joining…" : "Join"}
      </button>
      <p className="pt-3 text-sm text-zinc-500 text-center">
        Already have an account?{" "}
        <Link href={signInHref} className="text-zinc-300 hover:text-white">
          Sign in
        </Link>
      </p>
    </form>
  );
}
