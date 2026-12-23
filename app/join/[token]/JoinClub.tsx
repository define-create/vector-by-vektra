"use client";

// Joining a Club from its link (#59, #60). A newcomer types only a name and
// is in as a Guest, kept on this device. Someone signed in joins with a tap.

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { MAX_NAME_LENGTH } from "@/lib/names";

interface Props {
  token: string;
  clubName: string;
  signedIn: boolean;
}

const primary =
  "w-full bg-zinc-100 text-zinc-900 rounded-lg px-4 py-3 text-base font-medium disabled:opacity-50";

export default function JoinClub({ token, clubName, signedIn }: Props) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function join(e?: React.FormEvent) {
    e?.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(signedIn ? { token } : { token, name }),
      });
      const data = (await res.json().catch(() => ({}))) as { status?: string; error?: string };
      if (res.status === 429) {
        setError("Too many tries. Wait a minute and try again.");
        return;
      }
      if (!res.ok) {
        setError(data.error ?? "Something went wrong. Please try again.");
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
      // An Account with no Player yet finds its name first; its Player then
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
        <Link href={`/sign-in?next=${encodeURIComponent(`/join/${token}`)}`} className="text-zinc-300 hover:text-white">
          Sign in
        </Link>
      </p>
    </form>
  );
}
