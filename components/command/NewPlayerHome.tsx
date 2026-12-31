import type { ReactNode } from "react";
import { LeaderboardTable } from "@/components/events/LeaderboardTable";
import { type LastEvent } from "@/lib/services/club-home";
import { type NewPlayerState } from "@/lib/services/preview-mode";
import { NEW_PLAYER_MATCHES } from "@/lib/new-player";
import { clubShortDate } from "@/lib/time/club-day";
import { RecordMatchButton } from "@/components/new-player/links";
import { IconLinkRow, List } from "@/components/List";
import { ButtonLink } from "@/components/Button";
import { ChartBarIcon, CirclePlusIcon, TrophyIcon, UserIcon, type VectorIcon } from "@/components/VectorIcons";

/** What the first Matches give a New Player, on Home before their first (#95), each with its milestone icon (#142). */
const WHAT_YOU_GET: { Icon: VectorIcon; when: string; what: string }[] = [
  { Icon: CirclePlusIcon, when: "Your first Match", what: "Starts your Match history and puts you on your Club's Leaderboard." },
  { Icon: ChartBarIcon, when: `${NEW_PLAYER_MATCHES} Matches`, what: "Unlocks your Rating, your Form, and what's driving them." },
  { Icon: TrophyIcon, when: "A day of play", what: "Builds the Event's Leaderboard and Podium, for everyone to see." },
];

const matchWord = (n: number) => (n === 1 ? "Match" : "Matches");

/** Stats › Events, which opens on the last Event they played in (#94). */
const LAST_EVENT_HREF = "/stats?tab=events";

/**
 * A New Player's Home (#95), from the New Player rule: before the first Match,
 * one button and what's to come; after it, their progress to a Rating and the
 * last Event they played in. Everything shown is real: no examples.
 */
export function NewPlayerHome({
  name,
  state,
  lastEvent,
  matches,
}: {
  name: string | null;
  state: NewPlayerState;
  lastEvent: LastEvent | null;
  /** Home's Recent Matches, which go between the progress and the last Event (#142). */
  matches?: ReactNode;
}) {
  if (state.matchCount === 0) return <BeforeFirstMatch name={name} hasPlayer={state.hasPlayer} />;

  return (
    <div className="flex flex-col">
      <div className="px-5 pt-4 flex flex-col gap-6">
        <RecordMatchButton plus />
        <RatingProgress played={state.matchCount} left={state.matchesToRating} />
      </div>
      {matches}
      {lastEvent && <LastEventCard event={lastEvent} />}
    </div>
  );
}

function BeforeFirstMatch({ name, hasPlayer }: { name: string | null; hasPlayer: boolean }) {
  return (
    <div className="flex flex-1 flex-col gap-5 px-5 pt-6 pb-5">
      <div className="flex flex-col gap-2.5">
        <h1 className="text-title text-ink">{name ? `Welcome, ${name}` : "Welcome"}</h1>
        <p className="text-body text-sub">Record a Match you just played. Vector does the rest.</p>
      </div>
      <RecordMatchButton plus>Record your first Match</RecordMatchButton>

      <section aria-labelledby="what-you-get">
        <p id="what-you-get" className="mb-2.5 text-label text-meta">
          What you&apos;ll get
        </p>
        <ol className="card py-0 divide-y divide-hairline">
          {WHAT_YOU_GET.map(({ Icon, when, what }, i) => (
            <li key={when} className="flex items-center gap-3.5 py-3.5">
              <MilestoneIcon Icon={Icon} first={i === 0} />
              <div>
                <p className="text-base font-semibold text-ink">{when}</p>
                <p className="mt-0.5 text-small text-sub">{what}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* Set up sends an Account that has a Player straight back, so only one without sees it. */}
      {!hasPlayer && (
        <List className="mt-auto">
          <IconLinkRow
            href="/setup"
            Icon={UserIcon}
            name="Played here before?"
            line="Get the Matches already recorded for you"
          />
        </List>
      )}
    </div>
  );
}

/** A milestone icon (docs/design.md › Home): 40px round, zinc-800 with a zinc-300 icon; the first is green. */
function MilestoneIcon({ Icon, first }: { Icon: VectorIcon; first: boolean }) {
  return (
    <span
      aria-hidden
      className={`flex size-10 shrink-0 items-center justify-center rounded-full ${
        first ? "bg-action/14 text-action-text" : "bg-raised text-sub"
      }`}
    >
      <Icon size={22} />
    </span>
  );
}

function RatingProgress({ played, left }: { played: number; left: number }) {
  const total = NEW_PLAYER_MATCHES;
  return (
    <section aria-label="Your Rating" className="card">
      <div className="flex items-baseline justify-between">
        <p className="text-base font-semibold text-ink">Your Rating</p>
        <p className="text-small text-meta tabular-nums">
          {played} of {total} Matches
        </p>
      </div>
      <div
        role="progressbar"
        aria-label="Matches to your Rating"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={played}
        className="mt-3 h-2 rounded-full bg-raised"
      >
        <div className="h-2 rounded-full bg-action" style={{ width: `${(played / total) * 100}%` }} />
      </div>
      <p className="mt-2.5 text-small text-sub">
        {left} more {matchWord(left)} to your Rating.
      </p>
    </section>
  );
}

/** Their last Event: its label with See it, a line saying which and how much they played, then its Leaderboard. */
function LastEventCard({ event }: { event: LastEvent }) {
  return (
    <section aria-labelledby="your-last-event" className="px-5 pt-1 pb-5">
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <p id="your-last-event" className="text-label text-meta">
          Your last Event
        </p>
        <ButtonLink href={LAST_EVENT_HREF} kind="quiet" small className="-my-2.5">
          See it
        </ButtonLink>
      </div>
      <p className="mb-2.5 text-caption text-meta">
        {event.name} · {clubShortDate(new Date(event.date))} · you played {event.matchesPlayed} {matchWord(event.matchesPlayed)}
      </p>
      <LeaderboardTable players={event.leaderboard} hideLabel />
    </section>
  );
}
