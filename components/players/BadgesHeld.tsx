import type { HeldBadge } from "@/lib/services/honours";
import { BadgeIcon } from "@/components/players/BadgeIcon";
import { MetricInfoSheet } from "@/components/command/MetricInfoSheet";
import { TERM_INFO } from "@/lib/explanations";

/**
 * Your Badges, on the Player's Profile (#90, #110): each Badge they hold, with
 * its drawing, the Club it was given in, what it means, and the note that came
 * with it, which only they and that Club's Admins see. Nothing when they hold none.
 */
export function BadgesHeld({ badges }: { badges: HeldBadge[] }) {
  if (badges.length === 0) return null;
  return (
    <div className="mx-5 mb-3 rounded-xl bg-zinc-800/60 px-4 py-4">
      <div className="mb-3 flex items-center gap-1.5">
        <p className="text-sm font-semibold text-zinc-200">Your Badges</p>
        <MetricInfoSheet metric={TERM_INFO.badge} />
      </div>
      <ul aria-label="Your Badges" className="flex flex-col gap-4">
        {badges.map((b) => (
          <li key={b.id} className="flex items-start gap-3">
            <BadgeIcon id={b.badgeId} kind={b.kind} name={b.name} size={32} />
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-sm font-medium text-zinc-100">{b.name}</span>
                <span className="text-xs text-zinc-500">{b.clubName ?? "Every Club"}</span>
              </span>
              {b.description && <span className="text-sm text-zinc-400">{b.description}</span>}
              {b.note && <span className="text-sm text-zinc-200">“{b.note}”</span>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
