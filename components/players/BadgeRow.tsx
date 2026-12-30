import type { ReactNode } from "react";

import type { ShownBadge } from "@/lib/services/honours";
import { BadgeIcon } from "@/components/players/BadgeIcon";

/**
 * One Badge in a list of them (#109, #110): its drawing, its name, a line
 * saying where it's from, and what it means. Anything more, like the note
 * that came with it, goes underneath.
 */
export function BadgeRow({ badge, from, children }: { badge: ShownBadge; from: string; children?: ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <BadgeIcon id={badge.id} kind={badge.kind} name={badge.name} size={32} />
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="text-sm font-medium text-zinc-100">{badge.name}</p>
        <p className="text-caption text-meta">{from}</p>
        {badge.description && <p className="text-sm text-zinc-400 leading-relaxed">{badge.description}</p>}
        {children}
      </div>
    </li>
  );
}
