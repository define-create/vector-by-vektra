import type { BadgeKind } from "@/app/generated/prisma/client";

/**
 * Each Badge's drawing (#107), keyed by its id: stroke only, on a 24 grid.
 * Vector adds Honours by migration, so a new Honour adds its drawing here in
 * the same change. A Badge with no drawing yet gets the star.
 */
const DRAWINGS: Record<string, string> = {
  honour_founders: "M5.5 21.5V3.5 M5.5 4h12l-2.5 4.5 2.5 4.5h-12",
  honour_club_legend: "M3 19h18 M4 16L3 7l5 4 4-7 4 7 5-4-1 9z",
  honour_club_champion: "M8 4h8v5a4 4 0 0 1-8 0V4z M8 6H5a3 3 0 0 0 3 4 M16 6h3a3 3 0 0 1-3 4 M12 13v4 M8 20h8 M10 17h4",
  honour_player_of_the_season:
    "M4 6h16v15H4z M4 10h16 M8 3v5 M16 3v5 M12 12.3l1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.3-2.4 1.3.5-2.6-1.9-1.8 2.6-.4z",
  honour_rookie_of_the_year: "M12 21v-9 M12 12c0-4-3-6.5-7.5-6.5 0 4 3 6.5 7.5 6.5z M12 15c0-3.5 2.5-6 6.5-6 0 3.5-2.5 6-6.5 6z M8 21h8",
  honour_player_of_the_day: "M13.5 2L5 13.5h6.5L10 22l9-12h-6.5z",
  honour_most_improved: "M3 17l6-6 4 4 8-8 M15 7h6v6",
  honour_good_sport: "M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.2a4.2 4.2 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z",
  honour_welcomer: "M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M3 21c0-4 3-6.5 7-6.5s7 2.5 7 6.5 M19.5 7.5v6 M16.5 10.5h6",
  honour_mentor: "M2 9l10-5 10 5-10 5z M6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5 M22 9v6",
  honour_organiser: "M9 3.5h6v3H9z M7.5 5H5v16h14V5h-2.5 M8.5 12.5l2.2 2.2 4.8-4.8 M8.5 18h7",
  honour_court_crew:
    "M14.7 6.3a4.3 4.3 0 0 0-5.7 5.5l-5.6 5.6a1.9 1.9 0 0 0 2.7 2.7L11.7 14.5a4.3 4.3 0 0 0 5.5-5.7l-2.6 2.6-2.6-.6-.6-2.6z",
};

const STAR = "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z";

/** Honours are amber; emerald is kept for Achievements. Supporter badges have no look yet. */
const INK: Record<BadgeKind, string> = {
  honour: "text-amber-400",
  achievement: "text-emerald-400",
  supporter: "text-zinc-300",
};

/**
 * One Badge, drawn alone with no outline, named for screen readers. Pointing
 * at it shows its name, and what it means when there's a description.
 */
export function BadgeIcon({
  id,
  kind,
  name,
  description = null,
  size,
}: {
  id: string;
  kind: BadgeKind;
  name: string;
  description?: string | null;
  size: number;
}) {
  return (
    <span title={description ? `${name}: ${description}` : name} className={`inline-flex shrink-0 ${INK[kind]}`}>
      <svg
        role="img"
        aria-label={name}
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={DRAWINGS[id] ?? STAR} />
      </svg>
    </span>
  );
}
