"use client";

import { useId, useState } from "react";

import type { BadgeKind } from "@/app/generated/prisma/client";
import type { ShownBadge } from "@/lib/services/honours";
import { BadgeIcon } from "@/components/players/BadgeIcon";
import { BottomSheet } from "@/components/BottomSheet";

/** At most this many Badges beside a name, so long names keep their room. */
export const BADGES_BESIDE_A_NAME = 2;

/**
 * A Player's Badges, shown beside their name (#90, #108): Honours given in
 * this Club, and Badges that show everywhere, as icons. The first two show,
 * in the list's order, and the second carries a count of the rest. Nothing
 * when they have none. The count overhangs to the right: a row leaves room for it.
 * Tapping them opens the Player's Badges sheet, with every one (#109).
 */
export function PlayerBadges({ name, badges, className = "" }: { name: string; badges?: ShownBadge[]; className?: string }) {
  const [open, setOpen] = useState(false);
  const describedBy = useId();
  if (!badges || badges.length === 0) return null;
  const shown = badges.slice(0, BADGES_BESIDE_A_NAME);
  const more = badges.length - shown.length;
  const title = `${name}'s Badges`;
  const names = shown.map((badge) => badge.name).join(", ");
  const spoken = more > 0 ? `${names} and ${more} more ${more === 1 ? "Badge" : "Badges"}` : names;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={title}
        aria-describedby={describedBy}
        aria-haspopup="dialog"
        className={`flex items-center gap-1 -my-1 py-1 cursor-pointer ${className}`}
      >
        {shown.map((badge, i) => (
          <span key={badge.id} className="relative flex">
            <BadgeIcon id={badge.id} kind={badge.kind} name={badge.name} description={badge.description} size={18} />
            {more > 0 && i === shown.length - 1 && (
              <span aria-hidden="true" className="absolute -top-1.5 -right-2.5 min-w-[15px] rounded-full bg-zinc-700 px-[3px] text-center text-[9px] leading-[15px] font-semibold text-zinc-200 ring-2 ring-zinc-900">
                +{more}
              </span>
            )}
          </span>
        ))}
        <span id={describedBy} className="sr-only">
          {spoken}
        </span>
      </button>

      {open && (
        <BottomSheet title={title} onClose={() => setOpen(false)}>
          <ul className="flex flex-col gap-4">
            {badges.map((badge) => (
              <li key={badge.id} className="flex items-start gap-3">
                <BadgeIcon id={badge.id} kind={badge.kind} name={badge.name} size={32} />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-zinc-100">{badge.name}</p>
                  <p className="text-xs text-zinc-500">{kindAndClub(badge)}</p>
                  {badge.description && <p className="mt-1 text-sm text-zinc-400 leading-relaxed">{badge.description}</p>}
                </div>
              </li>
            ))}
          </ul>
        </BottomSheet>
      )}
    </>
  );
}

/** How each kind of Badge is named in the sheet. */
const KIND: Record<BadgeKind, string> = { honour: "Honour", achievement: "Achievement", supporter: "Supporter" };

/** "Honour · <Club>" (or "Every Club"); other kinds by their name alone. */
function kindAndClub(badge: ShownBadge): string {
  return badge.kind === "honour" ? `${KIND.honour} · ${badge.clubName ?? "Every Club"}` : KIND[badge.kind];
}
