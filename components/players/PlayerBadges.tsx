"use client";

import { useState } from "react";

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
  if (!badges || badges.length === 0) return null;
  const shown = badges.slice(0, BADGES_BESIDE_A_NAME);
  const more = badges.length - shown.length;
  const title = `${name}'s Badges`;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={title}
        aria-haspopup="dialog"
        className={`flex items-center gap-1 -my-1 py-1 cursor-pointer ${className}`}
      >
        {shown.map((badge, i) => (
          <span key={badge.id} className="relative flex">
            <BadgeIcon id={badge.id} kind={badge.kind} name={badge.name} description={badge.description} size={18} />
            {more > 0 && i === shown.length - 1 && (
              <span className="absolute -top-1.5 -right-2.5 min-w-[15px] rounded-full bg-zinc-700 px-[3px] text-center text-[9px] leading-[15px] font-semibold text-zinc-200 ring-2 ring-zinc-900">
                +{more}
              </span>
            )}
          </span>
        ))}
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

/** "Honour · <Club>" (or "Every Club"), "Achievement" or "Supporter". */
function kindAndClub(badge: ShownBadge): string {
  if (badge.kind === "honour") return `Honour · ${badge.clubName ?? "Every Club"}`;
  return badge.kind === "achievement" ? "Achievement" : "Supporter";
}
