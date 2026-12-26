import type { ShownBadge } from "@/lib/services/honours";

/** At most this many Badges beside a name, so long names keep their room. */
export const BADGES_BESIDE_A_NAME = 2;

/**
 * A Player's Badges, shown beside their name (#90): Honours given in this
 * Club, and Badges that show everywhere, the first two in the list's order.
 * Pointing at one shows what it means. Nothing when they have none.
 */
export function PlayerBadges({ name, badges, className = "" }: { name: string; badges?: ShownBadge[]; className?: string }) {
  if (!badges || badges.length === 0) return null;
  return (
    <ul aria-label={`${name}'s Badges`} className={`flex flex-wrap gap-1 ${className}`}>
      {badges.slice(0, BADGES_BESIDE_A_NAME).map((badge) => (
        <li
          key={badge.name}
          title={badge.description ?? undefined}
          className="rounded-full bg-zinc-700 px-2 py-0.5 text-xs font-medium text-zinc-300"
        >
          {badge.name}
        </li>
      ))}
    </ul>
  );
}
