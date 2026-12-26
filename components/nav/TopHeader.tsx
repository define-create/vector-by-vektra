"use client";

import { useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { FeedbackSheet } from "@/components/nav/FeedbackSheet";
import { GuestEmailSheet } from "@/components/auth/GuestEmailSheet";
import { ClubSwitcher } from "@/components/nav/ClubSwitcher";
import type { ClubChoice } from "@/lib/services/open-club";

/**
 * clubName: the open Club, shown in the middle (#58). With more than one Club
 * in `clubs`, it's a switcher (#78). A closed Club says so under the header (#85).
 */
export default function TopHeader({
  clubName,
  clubs = [],
  openClubId = null,
  closed = false,
}: {
  clubName: string | null;
  clubs?: ClubChoice[];
  openClubId?: string | null;
  closed?: boolean;
}) {
  const { data: session, update } = useSession();
  const isAdmin = session?.user?.role === "admin";
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  // A Guest has no email to be replied to: Feedback asks for one first (#103).
  const [askingEmail, setAskingEmail] = useState(false);
  const [signedInWithEmail, setSignedInWithEmail] = useState(false);

  return (
    <header className="pt-safe-top shrink-0 border-b border-zinc-800 bg-zinc-950">
      <div className="mx-auto flex h-14 w-full max-w-xl items-center justify-between px-5">
        {/* Left: logo + wordmark */}
        <div className="flex items-center gap-2">
          <div className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
          <span className="text-base font-bold text-zinc-50">Vector</span>
        </div>

        {/* Center: the open Club, or the switcher between the Account's Clubs */}
        <ClubSwitcher
          clubName={clubName}
          clubs={clubs}
          openClubId={openClubId}
          starterName={session?.user?.name?.trim() || undefined}
          canStart={session?.user?.guest !== true}
          // The Admin link follows the Club just opened (#78).
          onSwitched={() => update?.({ clubSwitched: true })}
        />

        {/* Right: admin gear + profile */}
        <div className="flex items-center gap-3">
          {isAdmin && (
            <Link href="/admin" aria-label="Admin">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="text-zinc-400">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />
              </svg>
            </Link>
          )}
          <button
            type="button"
            onClick={() => {
              if (session?.user?.guest) setAskingEmail(true);
              else setFeedbackOpen(true);
            }}
            aria-label="Send feedback"
            className="text-zinc-400 hover:text-zinc-200 transition-colors"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
          </button>
          <Link href="/profile" aria-label="Profile">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="text-zinc-400">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" />
            </svg>
          </Link>
        </div>
      </div>
      {closed && (
        <p role="status" className="border-t border-zinc-800 bg-zinc-900 px-5 py-2 text-center text-sm text-zinc-400">
          {clubName ? `${clubName} is closed.` : "This Club is closed."} Its history stays, but nothing new can be recorded.
        </p>
      )}
      {askingEmail && (
        <GuestEmailSheet
          title="Add your email to send Feedback"
          onAdded={setSignedInWithEmail}
          onClose={() => {
            setAskingEmail(false);
            // Signed in with the new email: on to the Feedback it was opened for.
            // If the sign-in didn't work, the sheet said to sign in with the email.
            if (signedInWithEmail) setFeedbackOpen(true);
            setSignedInWithEmail(false);
          }}
        />
      )}
      {session?.user?.email && (
        <FeedbackSheet
          open={feedbackOpen}
          onClose={() => setFeedbackOpen(false)}
          userEmail={session.user.email}
        />
      )}
    </header>
  );
}
