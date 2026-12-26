/**
 * A Player's Badges, shown beside their name (#90): Honours given in this
 * Club, and Badges that show everywhere. Nothing when they have none.
 */
export function PlayerBadges({ name, badges, className = "" }: { name: string; badges?: string[]; className?: string }) {
  if (!badges || badges.length === 0) return null;
  return (
    <ul aria-label={`${name}'s Badges`} className={`flex flex-wrap gap-1 ${className}`}>
      {badges.map((badge, i) => (
        <li key={`${badge}-${i}`} className="rounded-full bg-zinc-700 px-2 py-0.5 text-xs font-medium text-zinc-300">
          {badge}
        </li>
      ))}
    </ul>
  );
}
