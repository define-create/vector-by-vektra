"use client";

// The setup screen (/setup) for an Account with no Player. An email never
// verified is verified first, with an emailed code (#56). Then someone who has
// played here is told to ask for their Invite, since a Claim needs an Invite or
// an Admin (#70), and anyone else makes a new Player, warned first about
// Unclaimed Players with a similar name.

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import EmailCodeSignIn from "@/components/auth/EmailCodeSignIn";
import { ASK_FOR_INVITE } from "@/lib/invites";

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

const card = "rounded-xl border border-zinc-700 bg-zinc-800/60 px-5 py-5 flex flex-col gap-3";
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
          Your stats will appear here once your profile is set up.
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
// State B — email verified. Someone who has played here gets their history
// with an Invite: a Claim needs an Invite or an Admin (#70). Anyone else makes
// a new Player.
// ---------------------------------------------------------------------------

export function PlayerSetup({ emailVerified, userDisplayName, userEmail }: Props) {
  const router = useRouter();

  // Card 2 — start fresh
  const [displayName, setDisplayName] = useState(userDisplayName);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [warningProfiles, setWarningProfiles] = useState<Player[]>([]);
  const [warningDismissed, setWarningDismissed] = useState(false);
  const debouncedDisplayName = useDebounce(displayName, 400);

  // Warning: watch Card 2 display name for Unclaimed Players with a similar name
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
      setCreateError(data.error ?? "Unable to create profile — please try again.");
    } catch {
      setCreateError("Network error. Please try again.");
    } finally {
      setCreating(false);
    }
  }

  if (!emailVerified) return <UnverifiedState userEmail={userEmail} />;

  return (
    <div className="flex flex-col gap-4 pt-10">
      {/* Page header — outside any card */}
      <div className="pb-1">
        <h2 className="text-lg font-semibold text-zinc-100">Set up your profile</h2>
        <p className="text-sm text-zinc-400 mt-1 leading-relaxed">
          If you&apos;ve played in any tracked matches, your stats are already recorded.
        </p>
      </div>

      {/* Card 1 — find your stats (primary) */}
      <div className={card}>
        <div className="flex items-start gap-3">
          <div className="shrink-0 w-8 h-8 rounded-full bg-zinc-200 text-zinc-900 flex items-center justify-center font-bold text-sm mt-0.5">
            1
          </div>
          <div>
            <h3 className="text-sm font-semibold text-zinc-100 leading-snug">Already played here</h3>
            <p className="text-xs text-zinc-500 mt-0.5 leading-relaxed">Get your stats from past Matches</p>
          </div>
        </div>

        <div className="border-t border-zinc-700/50 pt-3 flex flex-col gap-3">
          <p className={body}>
            {ASK_FOR_INVITE} Open it on this phone and your Matches join your Account.
          </p>
        </div>
      </div>

      {/* Divider — amber glow pill */}
      <div className="flex items-center gap-0">
        <div className="flex-1 border-t border-zinc-600" />
        <span
          className="mx-3 border border-amber-500/60 bg-amber-950/60 text-amber-300 text-xs font-bold tracking-widest rounded-full px-5 py-2 shrink-0"
          style={{ boxShadow: "0 0 12px 0 rgba(180, 100, 0, 0.25)" }}
        >OR</span>
        <div className="flex-1 border-t border-zinc-600" />
      </div>

      {/* Card 2 — new here (same treatment as Card 1) */}
      <div className={card}>
        <div className="flex items-start gap-3">
          <div className="shrink-0 w-8 h-8 rounded-full bg-zinc-200 text-zinc-900 flex items-center justify-center font-bold text-sm mt-0.5">
            2
          </div>
          <div>
            <h3 className="text-sm font-semibold text-zinc-100 leading-snug">New here</h3>
            <p className="text-xs text-zinc-500 mt-0.5 leading-relaxed">Haven&apos;t played in any tracked matches yet? Create a fresh profile.</p>
          </div>
        </div>

        <div className="border-t border-zinc-700/50 pt-3 flex flex-col gap-3">
          <input
            type="text"
            value={displayName}
            onChange={(e) => {
              setDisplayName(e.target.value);
              setCreateError(null);
              setWarningDismissed(false);
            }}
            placeholder="Your display name…"
            className="w-full rounded-lg border border-zinc-600 bg-zinc-900 px-4 py-3 text-zinc-50 placeholder-zinc-500 focus:border-zinc-400 focus:outline-none text-sm"
          />

          {/* Warning — similar unclaimed profiles found */}
          {warningProfiles.length > 0 && !warningDismissed && (
            <div className="rounded-xl border border-amber-800/60 bg-amber-900/10 p-4 flex flex-col gap-3">
              <p className="text-sm text-amber-300">
                We found Players with similar names. If one of these is you, ask for your Invite instead.
              </p>
              <ul className="flex flex-col gap-2">
                {warningProfiles.map((p) => (
                  <li key={p.id}>
                    <div>
                      <p className="text-sm text-zinc-200">{p.displayName}</p>
                      <p className="text-xs text-zinc-500">
                        {p.matchCount != null
                          ? p.matchCount === 0
                            ? "No matches yet"
                            : `${p.matchCount} match${p.matchCount === 1 ? "" : "es"}`
                          : ""}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => setWarningDismissed(true)}
                className="self-start text-xs text-zinc-400 underline underline-offset-2 hover:text-zinc-200"
              >
                None of these are me — create fresh profile
              </button>
            </div>
          )}

          {/* Show create button only when no warning or warning dismissed */}
          {(warningProfiles.length === 0 || warningDismissed) && (
            <button
              type="button"
              onClick={handleCreate}
              disabled={creating || !displayName.trim()}
              className="w-full rounded-lg bg-zinc-700 px-4 py-3 text-sm font-medium text-zinc-100 hover:bg-zinc-600 active:bg-zinc-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              {creating ? "Creating…" : "Create Profile"}
            </button>
          )}
          {createError && <p className="text-sm text-amber-400">{createError}</p>}
        </div>
      </div>
    </div>
  );
}
