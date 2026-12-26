import type { HeldHonour } from "@/lib/services/honours";
import { MetricInfoSheet } from "@/components/command/MetricInfoSheet";
import { TERM_INFO } from "@/lib/explanations";

/**
 * The Honours a Player holds, on their Profile (#90): each with the Club it
 * was given in, what it means, and the note that came with it, which only
 * they and that Club's Admins see. Nothing when they hold none.
 */
export function HonoursHeld({ honours }: { honours: HeldHonour[] }) {
  if (honours.length === 0) return null;
  return (
    <div className="mx-5 mb-3 rounded-xl bg-zinc-800/60 px-4 py-4">
      <div className="mb-3 flex items-center gap-1.5">
        <p className="text-sm font-semibold text-zinc-200">Your Honours</p>
        <MetricInfoSheet metric={TERM_INFO.honour} />
      </div>
      <ul aria-label="Your Honours" className="flex flex-col gap-3">
        {honours.map((h) => (
          <li key={h.id} className="flex flex-col gap-0.5">
            <span className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-zinc-700 px-2 py-0.5 text-xs font-medium text-zinc-300">{h.name}</span>
              <span className="text-xs text-zinc-500">{h.clubName ?? "Every Club"}</span>
            </span>
            {h.description && <span className="text-sm text-zinc-400">{h.description}</span>}
            {h.note && <span className="text-sm text-zinc-200">“{h.note}”</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
