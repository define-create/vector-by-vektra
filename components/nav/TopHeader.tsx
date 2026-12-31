"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { ClubSwitcher } from "@/components/nav/ClubSwitcher";
import { HeaderBar } from "@/components/nav/HeaderBar";
import { Notice } from "@/components/Notice";
import { SettingsIcon, UserIcon } from "@/components/VectorIcons";
import { initialsOf } from "@/lib/names";
import type { ClubChoice } from "@/lib/services/open-club";

/**
 * The header (#114, docs/design.md): the wordmark above the open Club (#58), which is a switcher
 * between the Account's Clubs (#78) and starts another (#83). The Admin gear is on the left for
 * Admins, and Profile on the right shows the Player's initials. A closed Club says so under the
 * header (#85), in an Information notice with no title (#143). Feedback is on Profile.
 */
export default function TopHeader({
  clubName,
  clubs = [],
  openClubId = null,
  closed = false,
  nickname = null,
}: {
  clubName: string | null;
  clubs?: ClubChoice[];
  openClubId?: string | null;
  closed?: boolean;
  /** The Player's Nickname, for the initials on the Profile button. */
  nickname?: string | null;
}) {
  const { data: session, update } = useSession();
  const isAdmin = session?.user?.role === "admin";
  const initials = initialsOf(nickname);

  return (
    <HeaderBar
      left={
        isAdmin && (
          <Link href="/admin" aria-label="Admin" className="flex size-10 items-center justify-center text-meta">
            <SettingsIcon size={22} />
          </Link>
        )
      }
      // No Club yet (#83): the centre holds the wordmark alone.
      club={
        (clubName || clubs.length > 0) && (
          <ClubSwitcher
            clubName={clubName}
            clubs={clubs}
            openClubId={openClubId}
            starterName={session?.user?.name?.trim() || undefined}
            canStart={session?.user?.guest !== true}
            // The Admin link follows the Club just opened (#78).
            onSwitched={() => update?.({ clubSwitched: true })}
          />
        )
      }
      right={
        <Link
          href="/profile"
          aria-label="Profile"
          className="relative flex size-9 items-center justify-center rounded-full bg-raised text-caption font-semibold text-zinc-200 after:absolute after:-inset-1"
        >
          {initials ?? <UserIcon size={20} />}
        </Link>
      }
      below={
        closed && (
          <div className="mx-auto w-full max-w-xl px-5">
            <Notice kind="info" stays>
              {clubName ? `${clubName} is closed.` : "This Club is closed."} Its history stays, but nothing new can be recorded.
            </Notice>
          </div>
        )
      }
    />
  );
}
