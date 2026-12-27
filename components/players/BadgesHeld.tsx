"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { BADGES_BESIDE_A_NAME, type HeldBadge } from "@/lib/services/honours";
import { BadgeIcon } from "@/components/players/BadgeIcon";
import { BadgeRow } from "@/components/players/BadgeRow";
import { BottomSheet } from "@/components/BottomSheet";
import { MetricInfoSheet } from "@/components/command/MetricInfoSheet";
import { TERM_INFO } from "@/lib/explanations";

const PILL = "rounded-full border px-3 py-1 text-xs font-medium transition-colors disabled:opacity-50";
const PILL_ON = `${PILL} border-emerald-700 bg-emerald-950 text-emerald-300`;
const PILL_OFF = `${PILL} border-zinc-700 text-zinc-400 hover:text-zinc-200`;

/**
 * Your Badges, on the Player's Profile (#90, #110): each Badge they hold, with
 * its drawing, the Club it was given in, what it means, and the note that came
 * with it, which only they and that Club's Admins see. Nothing when they hold none.
 * They choose which 2 show beside their name (#111): choosing a third asks
 * which of the two to swap out.
 */
export function BadgesHeld({ badges }: { badges: HeldBadge[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The Badge waiting for a place, while the swap prompt is open. */
  const [toSwapIn, setToSwapIn] = useState<HeldBadge | null>(null);

  if (badges.length === 0) return null;
  const chosen = badges.filter((b) => b.chosen);

  async function save(badge: HeldBadge, show: boolean, swapOut?: HeldBadge) {
    setBusy(true);
    setError(null);
    setToSwapIn(null);
    const res = await fetch(`/api/account/badges/${badge.givenId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(swapOut ? { show, swapOut: swapOut.givenId } : { show }),
    }).catch(() => null);
    setBusy(false);
    if (res?.ok) return router.refresh();
    const body = (await res?.json().catch(() => null)) as { error?: string } | null;
    setError(body?.error ?? "That didn't save. Try again.");
  }

  function toggle(badge: HeldBadge) {
    if (badge.chosen) return save(badge, false);
    if (chosen.length >= BADGES_BESIDE_A_NAME) return setToSwapIn(badge);
    return save(badge, true);
  }

  return (
    <div className="mx-5 mb-3 rounded-xl bg-zinc-800/60 px-4 py-4">
      <div className="mb-3 flex items-center gap-1.5">
        <p className="text-sm font-semibold text-zinc-200">Your Badges</p>
        <MetricInfoSheet metric={TERM_INFO.badge} />
        <p className="ml-auto text-xs text-zinc-500">
          Beside your name: {chosen.length} of {BADGES_BESIDE_A_NAME}
        </p>
      </div>
      {error && (
        <p role="alert" className="mb-3 text-sm text-rose-400">
          {error}
        </p>
      )}
      <ul aria-label="Your Badges" className="flex flex-col gap-4">
        {badges.map((b) => (
          <BadgeRow key={b.givenId} badge={b} from={b.clubName ?? "Every Club"}>
            {b.note && <p className="text-sm text-zinc-200">“{b.note}”</p>}
            <button
              type="button"
              aria-pressed={b.chosen}
              disabled={busy}
              onClick={() => toggle(b)}
              className={`mt-1.5 self-start ${b.chosen ? PILL_ON : PILL_OFF}`}
            >
              {b.chosen ? "✓ Beside my name" : "Show beside my name"}
            </button>
          </BadgeRow>
        ))}
      </ul>

      {toSwapIn && (
        <BottomSheet title="Swap out which?" onClose={() => setToSwapIn(null)}>
          <p className="mb-4 text-sm text-zinc-400 leading-relaxed">
            Two Badges already show beside your name. Choose one to stop showing: {toSwapIn.name} will take its place.
          </p>
          <div className="flex flex-col gap-2">
            {chosen.map((c) => (
              <button
                key={c.givenId}
                type="button"
                aria-label={`Swap out ${c.name}`}
                onClick={() => save(toSwapIn, true, c)}
                className="flex items-center gap-3 rounded-xl border border-zinc-700 px-4 py-3 text-left text-sm text-zinc-100 hover:bg-zinc-800"
              >
                <BadgeIcon id={c.id} kind={c.kind} name={c.name} size={24} />
                {c.name}
              </button>
            ))}
          </div>
        </BottomSheet>
      )}
    </div>
  );
}
