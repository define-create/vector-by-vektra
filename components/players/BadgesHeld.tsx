import type { HeldBadge } from "@/lib/services/honours";
import { BadgeRow } from "@/components/players/BadgeRow";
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
          <BadgeRow key={b.givenId} badge={b} from={b.clubName ?? "Every Club"}>
            {b.note && <p className="text-sm text-zinc-200">“{b.note}”</p>}
          </BadgeRow>
        ))}
      </ul>
    </div>
  );
}
