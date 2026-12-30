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
import { Button, ButtonLink } from "@/components/Button";
import { Field } from "@/components/Field";
import { Notice } from "@/components/Notice";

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
      // Only an Account with no Player and no name yet comes back without
      // joining (#83): it sets up its Player first.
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
        {error && (
          <Notice kind="error" title={`Couldn't join ${clubName}`} onClose={() => setError(null)}>
            {error}
          </Notice>
        )}
        <Button kind="main" full onClick={() => join()} disabled={busy}>
          {busy ? "Joining…" : `Join ${clubName}`}
        </Button>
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
          <ButtonLink kind="main" full href={signInHref}>
            Sign in with your email
          </ButtonLink>
        )}
        {found.unclaimed && (
          <p className="text-base text-zinc-400">If that&apos;s you, ask a member or Admin for your Invite.</p>
        )}
        {found.guest && (
          <p className="text-base text-zinc-400">
            If you joined as a Guest on another phone, ask an Admin to reconnect you.
          </p>
        )}
        {error && (
          <Notice kind="error" title={`Couldn't join ${clubName}`} onClose={() => setError(null)}>
            {error}
          </Notice>
        )}
        <Button kind="secondary" full onClick={() => join(undefined, true)} disabled={busy}>
          {busy ? "Joining…" : `I'm a different ${nameMatch.name}`}
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={join} className="space-y-3">
      <h1 className="text-2xl font-semibold">Join {clubName}</h1>
      <p className="text-base text-zinc-500">Type your name and you&apos;re in.</p>
      <Field
        label="Your name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        required
        maxLength={MAX_NAME_LENGTH}
        autoComplete="name"
        autoFocus
        problem={error}
      />
      <Button kind="main" full type="submit" disabled={busy}>
        {busy ? "Joining…" : "Join"}
      </Button>
      <p className="pt-3 text-sm text-zinc-500 text-center">
        Already have an account?{" "}
        <Link href={signInHref} className="text-zinc-300 hover:text-white">
          Sign in
        </Link>
      </p>
    </form>
  );
}
