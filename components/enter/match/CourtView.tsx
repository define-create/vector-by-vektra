"use client";

import type { ReactNode } from "react";
import type { Draft, Team } from "@/lib/enter/draft";
import { CourtSpot, ResultBelow, courtState, scoreLabel, teamOf } from "./court-parts";
import { focus } from "./ui";

/**
 * The Court layout (#151): the Match on a court seen from above, their half beyond the net and
 * yours nearest you. Each spot is a Player's name, or an empty dashed pill; the spot being filled
 * glows. Once the score is in, it sits on the net, each kitchen has its Team's W or L, the winners'
 * half glows and the losers' names fade, and the result line goes below the court. Once the four
 * are in, the service boxes are shorter, so the score in one tap fits under the court. What's asked
 * next (the names or the score) comes in as `children`, under the court. Baseline (#152) works the
 * same way, drawn from your baseline.
 */
export default function CourtView({
  draft,
  filling,
  onSpot,
  onClearSlot,
  onChangeScore,
  children,
}: {
  draft: Draft;
  /** The spot being filled: -1 when all four are in. */
  filling: number;
  /** An empty spot was tapped: it's the one filled next. */
  onSpot: (slot: number) => void;
  onClearSlot: (slot: number) => void;
  /** The score box was tapped: the score in one tap again. */
  onChangeScore: () => void;
  children?: ReactNode;
}) {
  /** 80px service boxes while names go in, 48px once the four are in. */
  const { fourIn, scored, won } = courtState(draft);

  const spot = (slot: number) => (
    <div
      data-testid={`court-spot-${slot}`}
      className={`flex min-w-0 flex-1 items-center justify-center px-2 ${slot % 2 === 1 ? "border-l-2 border-(--em-court-line)" : ""}`}
    >
      <CourtSpot
        draft={draft}
        slot={slot}
        filling={filling}
        faded={won(teamOf(slot)) === false}
        nameSize="text-[19px]"
        onSpot={onSpot}
        onClearSlot={onClearSlot}
      />
    </div>
  );

  const service = (left: number, right: number) => (
    <div className={`flex ${fourIn ? "h-12" : "h-20"}`}>
      {spot(left)}
      {spot(right)}
    </div>
  );

  /** A kitchen: its Team's W or L once the score is in. */
  const kitchen = (team: Team) => {
    const result = won(team);
    return (
      <div
        data-testid={`kitchen-${team + 1}`}
        className={`relative h-[38px] bg-(--em-kitchen) ${team === 1 ? "border-t-2" : "border-b-2"} border-(--em-court-line)`}
      >
        {result !== null && (
          <span
            aria-hidden="true"
            className={`absolute top-1/2 left-2.5 grid h-[26px] w-[26px] -translate-y-1/2 place-items-center rounded-full text-[16px] font-extrabold ${
              result ? "bg-(--em-won) text-(--em-won-ink)" : "bg-(--em-lost) text-(--em-lost-ink)"
            }`}
          >
            {result ? "W" : "L"}
          </span>
        )}
      </div>
    );
  };

  /** A Team's half of the court: it glows once that Team has won. */
  const half = (team: Team, inner: ReactNode) => (
    <div data-testid={`half-${team + 1}`} data-won={won(team) === true} className={`relative ${won(team) ? "bg-(--em-glow)" : ""}`}>
      {inner}
    </div>
  );

  const points = (team: Team) => (
    <span
      className={`grid h-[38px] place-items-center text-[30px] font-extrabold ${won(team) ? "text-(--em-act-text)" : "text-(--em-sub)"}`}
    >
      {draft.scores[team]}
    </span>
  );

  return (
    <>
      <div
        data-testid="court"
        className="relative flex-none overflow-hidden rounded-2xl border-2 border-(--em-court-line) bg-(--em-court)"
      >
        {half(1, <>{service(2, 3)}{kitchen(1)}</>)}
        <div
          data-testid="net"
          aria-hidden="true"
          className="h-1.5 border-y-2 border-(--em-court-line) bg-[repeating-linear-gradient(90deg,var(--em-court-line)_0_3px,transparent_3px_7px)]"
        />
        {half(0, <>{kitchen(0)}{service(0, 1)}</>)}
        {scored && (
          <button
            type="button"
            aria-label={scoreLabel(draft)}
            onClick={onChangeScore}
            className={`absolute ${fourIn ? "top-12" : "top-20"} left-1/2 flex h-[82px] w-[70px] -translate-x-1/2 flex-col justify-center rounded-[14px] border-2 border-(--em-court-line) bg-(--em-bg) ${focus}`}
          >
            {points(1)}
            <span aria-hidden="true" className="mx-2.5 h-0.5 bg-(--em-edge)" />
            {points(0)}
          </button>
        )}
      </div>
      {scored && <ResultBelow draft={draft} />}
      {children}
    </>
  );
}
