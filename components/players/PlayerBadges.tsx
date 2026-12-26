import type { ShownBadge } from "@/lib/services/honours";
import { BadgeIcon } from "@/components/players/BadgeIcon";

/** At most this many Badges beside a name, so long names keep their room. */
export const BADGES_BESIDE_A_NAME = 2;

/**
 * A Player's Badges, shown beside their name (#90, #108): Honours given in
 * this Club, and Badges that show everywhere, as icons. The first two show,
 * in the list's order, and the second carries a count of the rest. Nothing
 * when they have none. The count overhangs to the right: a row leaves room for it.
 */
export function PlayerBadges({ name, badges, className = "" }: { name: string; badges?: ShownBadge[]; className?: string }) {
  if (!badges || badges.length === 0) return null;
  const shown = badges.slice(0, BADGES_BESIDE_A_NAME);
  const more = badges.length - shown.length;
  return (
    <ul aria-label={`${name}'s Badges`} className={`flex items-center gap-1 ${className}`}>
      {shown.map((badge, i) => (
        <li key={badge.id} className="relative flex">
          <BadgeIcon id={badge.id} kind={badge.kind} name={badge.name} description={badge.description} size={18} />
          {more > 0 && i === shown.length - 1 && (
            <span className="absolute -top-1.5 -right-2.5 min-w-[15px] rounded-full bg-zinc-700 px-[3px] text-center text-[9px] leading-[15px] font-semibold text-zinc-200 ring-2 ring-zinc-900">
              <span aria-hidden="true">+{more}</span>
              <span className="sr-only">
                {more} more {more === 1 ? "Badge" : "Badges"}
              </span>
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
