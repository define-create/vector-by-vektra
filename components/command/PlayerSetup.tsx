"use client";

// The setup screen (/setup) for an Account with no Player. An email never
// verified is verified first, with an emailed code (#56). Then two plain cards
// (#129): someone who has played here is told to ask for their Invite, since a
// Claim needs an Invite or an Admin (#70), and anyone else makes a new Player
// with a Nickname, warned first about Unclaimed Players with a similar name.

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import EmailCodeSignIn from "@/components/auth/EmailCodeSignIn";
import { ASK_FOR_INVITE } from "@/lib/invites";
import { Button } from "@/components/Button";
import { Notice } from "@/components/Notice";
import { Field } from "@/components/Field";
import { MAX_NAME_LENGTH } from "@/lib/names";

interface Player {
  id: string;
  displayName: string;
  rating: number;
  matchCount?: number;
  lastMatchDate?: string | null;
}

interface Props {
  emailVerified: boolean;
  userDisplayName: string;
  userEmail?: string;
}

function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

const card = "card flex flex-col gap-3";
const label = "text-xs font-medium uppercase tracking-widest text-zinc-500";
const body = "text-sm text-zinc-400 leading-relaxed";

// ---------------------------------------------------------------------------
// State A — email not verified (Accounts from before codes). A code sent to
// the email verifies it (#56).
// ---------------------------------------------------------------------------

function UnverifiedState({ userEmail }: { userEmail?: string }) {
  const router = useRouter();

  return (
    <div className="flex flex-col gap-5 pt-12">
      <div className={card}>
        <p className="text-sm text-zinc-300 leading-relaxed">
          Your stats will appear here once your Player is set up.
          First, verify your email.
        </p>
      </div>

      <div className={card}>
        <p className={label}>Verify Your Email</p>
        {userEmail ? (
          <>
            <p className={body}>
              We&apos;ll email a 6-digit code to <span className="text-zinc-300">{userEmail}</span>.
            </p>
            <EmailCodeSignIn fixedEmail={userEmail} onSignedIn={() => router.refresh()} />
          </>
        ) : (
          <p className={body}>Sign out, then sign in with a code sent to your email.</p>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// State B — email verified: "Played here before?" (ask for an Invite), "or",
// then "New here?" (make a new Player).
// ---------------------------------------------------------------------------

export function PlayerSetup({ emailVerified, userDisplayName, userEmail }: Props) {
  const router = useRouter();

  // New here? — start fresh
  const [displayName, setDisplayName] = useState(userDisplayName);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [warningProfiles, setWarningProfiles] = useState<Player[]>([]);
  const [warningDismissed, setWarningDismissed] = useState(false);
  const debouncedDisplayName = useDebounce(displayName, 400);

  // Warning: watch the Nickname for Unclaimed Players with a similar name
  useEffect(() => {
    if (!debouncedDisplayName.trim()) {
      setWarningProfiles([]);
      return;
    }
    fetch(
      `/api/players/search?q=${encodeURIComponent(debouncedDisplayName)}&unclaimed=true&includeStats=true`,
    )
      .then((r) => r.json())
      .then((data: { players: Player[] }) => setWarningProfiles(data.players ?? []))
      .catch(() => setWarningProfiles([]));
  }, [debouncedDisplayName]);

  async function handleCreate() {
    const name = displayName.trim();
    if (!name) return;
    setCreating(true);
    setCreateError(null);
    try {
      const res = await fetch("/api/players", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName: name }),
      });
      if (res.ok) { router.push("/command"); return; }
      const data = await res.json().catch(() => ({})) as { error?: string };
      setCreateError(data.error ?? "Couldn't create your Player. Please try again.");
    } catch {
      setCreateError("Network error. Please try again.");
    } finally {
      setCreating(false);
    }
  }

  if (!emailVerified) return <UnverifiedState userEmail={userEmail} />;

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-title text-ink">Set up your Player</h1>
        <p className="mt-1.5 text-body text-sub">
          If you&apos;ve played in any recorded Matches, your stats are already here.
        </p>
      </div>

      <section className="card">
        <h2 className="text-headline text-ink">Played here before?</h2>
        <p className="mt-1.5 text-small text-sub">
          {ASK_FOR_INVITE} Open it on this phone and your Matches join your Account.
        </p>
      </section>

      <div className="flex items-center gap-3">
        <span aria-hidden className="h-px flex-1 bg-zinc-800" />
        <p className="text-caption text-meta">or</p>
        <span aria-hidden className="h-px flex-1 bg-zinc-800" />
      </div>

      <section className="card">
        <h2 className="text-headline text-ink">New here?</h2>
        <p className="mt-1.5 mb-3 text-small text-sub">Start as a new Player.</p>

        <div className="flex flex-col gap-3">
          <Field
            label="Nickname"
            help="Other Players see it on Matches and Leaderboards."
            placeholder="Your nickname"
            autoComplete="nickname"
            maxLength={MAX_NAME_LENGTH}
            value={displayName}
            onChange={(e) => {
              setDisplayName(e.target.value);
              setCreateError(null);
              setWarningDismissed(false);
            }}
            problem={createError}
          />

          {/* Warning — similar unclaimed profiles found */}
          {warningProfiles.length > 0 && !warningDismissed && (
            <Notice
              kind="warning"
              title="Players with similar names"
              announce
              actions={[
                <Button key="new" kind="quiet" small onClick={() => setWarningDismissed(true)}>
                  None of these are me — start as a new Player
                </Button>,
              ]}
            >
              <p>If one of these is you, ask for your Invite instead.</p>
              <ul className="mt-3 flex flex-col gap-2">
                {warningProfiles.map((p) => (
                  <li key={p.id}>
                    <div>
                      <p className="text-ink">{p.displayName}</p>
                      <p className="text-caption text-meta">
                        {p.matchCount != null
                          ? p.matchCount === 0
                            ? "No Matches yet"
                            : `${p.matchCount} Match${p.matchCount === 1 ? "" : "es"}`
                          : ""}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </Notice>
          )}

          {/* Show create button only when no warning or warning dismissed */}
          {(warningProfiles.length === 0 || warningDismissed) && (
            <Button
              kind="main"
              full
              onClick={handleCreate}
              disabled={creating || !displayName.trim()}
            >
              {creating ? "Creating…" : "Create my Player"}
            </Button>
          )}
        </div>
      </section>
    </div>
  );
}
