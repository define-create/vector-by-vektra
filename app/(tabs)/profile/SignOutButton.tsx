"use client";

import { useState } from "react";
import { signOut } from "next-auth/react";
import { forgetGuestOnThisDevice, START_AFTER_GUEST, START_SCREEN } from "@/lib/after-sign-in";

const outline =
  "flex-1 rounded-xl border border-zinc-700 px-4 py-3 text-sm font-medium text-zinc-400 hover:border-zinc-500 hover:text-zinc-200 transition-colors";

/**
 * A Guest (#60) has no email to sign back in with: it's warned first, and its
 * device secret is forgotten, so the app doesn't sign it straight back in.
 */
export function SignOutButton({ guest }: { guest: boolean }) {
  const [confirming, setConfirming] = useState(false);

  async function signOutNow() {
    if (guest) await forgetGuestOnThisDevice();
    await signOut({ callbackUrl: guest ? START_AFTER_GUEST : START_SCREEN });
  }

  if (confirming) {
    return (
      <div className="flex-1 flex flex-col gap-2">
        <p className="text-sm text-zinc-400">
          You can&apos;t sign back in to a Guest. Your Matches stay, and an Admin can reconnect them.
        </p>
        <div className="flex gap-2">
          <button type="button" onClick={signOutNow} className={outline}>
            Sign out anyway
          </button>
          <button type="button" onClick={() => setConfirming(false)} className={outline}>
            Stay
          </button>
        </div>
      </div>
    );
  }

  return (
    <button type="button" onClick={() => (guest ? setConfirming(true) : signOutNow())} className={outline}>
      Sign Out
    </button>
  );
}
