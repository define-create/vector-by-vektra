import Link from "next/link";
import { LeaderboardTable } from "@/components/events/LeaderboardTable";
import { type LastEvent } from "@/lib/services/club-home";
import { type NewPlayerState, DEMO_PREVIEW_MATCH_THRESHOLD } from "@/lib/services/preview-mode";
import { clubShortDate } from "@/lib/time/club-day";

/** What the first Matches give a New Player, on Home before their first (#95). */
const WHAT_YOU_GET = [
  { mark: "1", when: "Your first Match", what: "Starts your Match history and puts you on your Club's Leaderboard." },
  { mark: String(DEMO_PREVIEW_MATCH_THRESHOLD), when: "Five Matches", what: "Unlocks your Rating, your Form, and what's driving them." },
  { mark: "★", when: "A day of play", what: "Builds the Event's Leaderboard and Podium, for everyone to see." },
];

const matches = (n: number) => `${n} ${n === 1 ? "Match" : "Matches"}`;

/**
 * A New Player's Home (#95), from the New Player rule: before the first Match,
 * one button and what's to come; after it, their progress to a Rating and the
 * last Event they played in. Everything shown is real: no examples.
 */
export function NewPlayerHome({
  name,
  state,
  lastEvent,
}: {
  name: string | null;
  state: NewPlayerState;
  lastEvent: LastEvent | null;
}) {
  if (state.matchCount === 0) return <BeforeFirstMatch name={name} hasPlayer={state.hasPlayer} />;

  return (
    <div className="px-5 pt-4 flex flex-col gap-4">
      <RecordButton>Record a Match</RecordButton>
      <RatingProgress played={state.matchCount} left={state.matchesToRating} />
      {lastEvent && <LastEventCard event={lastEvent} />}
    </div>
  );
}

function RecordButton({ children }: { children: string }) {
  return (
    <Link
      href="/enter"
      className="w-full rounded-lg bg-zinc-100 px-4 py-3 text-center text-base font-medium text-zinc-900"
    >
      {children}
    </Link>
  );
}

function BeforeFirstMatch({ name, hasPlayer }: { name: string | null; hasPlayer: boolean }) {
  return (
    <div className="px-5 pt-6 flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold text-zinc-50">{name ? `Welcome, ${name}` : "Welcome"}</h1>
        <p className="text-sm text-zinc-400 mb-2">Record a Match you just played. Vector does the rest.</p>
        <RecordButton>Record your first Match</RecordButton>
      </div>

      <section aria-label="What you'll get">
        <p className="text-xs font-medium uppercase tracking-widest text-zinc-500 mb-2">What you&apos;ll get</p>
        <ol className="rounded-xl bg-zinc-800">
          {WHAT_YOU_GET.map((step, i) => (
            <li key={step.when} className={`flex gap-3 px-4 py-3${i > 0 ? " border-t border-zinc-700/50" : ""}`}>
              <span
                aria-hidden
                className={`h-8 w-8 shrink-0 rounded-full border-2 flex items-center justify-center text-sm font-semibold ${
                  i === 0 ? "border-emerald-500" : "border-zinc-600"
                }`}
              >
                {step.mark}
              </span>
              <div>
                <p className="text-sm font-medium text-zinc-100">{step.when}</p>
                <p className="text-sm text-zinc-400 mt-0.5">{step.what}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {!hasPlayer && (
        <Link href="/setup" className="text-center text-sm text-zinc-500 hover:text-zinc-300">
          Already played here? Get your history
        </Link>
      )}
    </div>
  );
}

function RatingProgress({ played, left }: { played: number; left: number }) {
  const total = DEMO_PREVIEW_MATCH_THRESHOLD;
  return (
    <section aria-label="Your Rating" className="rounded-xl bg-zinc-800 px-4 py-4">
      <div className="flex items-baseline justify-between">
        <p className="text-sm font-medium text-zinc-100">Your Rating</p>
        <p className="text-sm text-zinc-400 tabular-nums">
          {played} of {total} Matches
        </p>
      </div>
      <div
        role="progressbar"
        aria-label="Matches to your Rating"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={played}
        className="mt-3 h-2 rounded-full bg-zinc-700"
      >
        <div className="h-2 rounded-full bg-emerald-500" style={{ width: `${(played / total) * 100}%` }} />
      </div>
      <p className="text-sm text-zinc-400 mt-2">
        {left} more {left === 1 ? "Match" : "Matches"} to your Rating, your Form and what&apos;s driving them.
      </p>
    </section>
  );
}

function LastEventCard({ event }: { event: LastEvent }) {
  return (
    <section aria-label="Your last Event">
      <p className="text-sm text-zinc-400 mb-2">
        {event.name} · {clubShortDate(new Date(event.date))}
      </p>
      <p className="text-xs text-zinc-500 mb-2">Your last Event · {matches(event.matchesPlayed)}</p>
      <LeaderboardTable players={event.leaderboard} />
    </section>
  );
}
