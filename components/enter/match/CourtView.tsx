"use client";

import type { ReactNode } from "react";
import { isFixed, nextSlot, resultLine, spotLabel, teamNames, winner, type Draft, type Team } from "@/lib/enter/draft";
import { PlusIcon } from "@/components/VectorIcons";
import { focus } from "./ui";

/**
 * The Court layout (#151): the Match on a court seen from above, their half beyond the net and
 * yours nearest you. Each spot is a Player's name, or an empty dashed pill; the spot being filled
 * glows. Once the score is in, it sits on the net, each kitchen has its Team's W or L, the winners'
 * half glows and the losers' names fade, and the result line goes below the court. Once the four
 * are in, the service boxes are shorter, so the score in one tap fits under the court. What's asked
 * next (the names or the score) comes in as `children`, under the court.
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
  const fourIn = nextSlot(draft) === -1;
  /** The score is on the court only while all four are in: a cleared name takes it off until the fourth is back. */
  const scored = fourIn && draft.scores[0] !== null && draft.scores[1] !== null;
  const w = scored ? winner(draft) : null;
  /** Whether a Team won: null until there's a winner on the court. */
  const won = (team: Team) => (w === null || w === "tie" ? null : w === team);

  const spot = (slot: number) => {
    const p = draft.slots[slot];
    let inner: ReactNode;
    if (!p) {
      const label = spotLabel(draft, slot);
      const on = slot === filling;
      inner = (
        <button
          type="button"
          aria-label={`${label}, ${on ? "being filled" : "empty"}`}
          onClick={() => onSpot(slot)}
          className={[
            "inline-flex h-10 max-w-full items-center gap-1 rounded-full border-2 bg-(--em-court) px-3.5 text-[15px] font-bold",
            on
              ? "border-solid border-(--em-act-text) text-(--em-act-text) shadow-[0_0_0_5px_var(--em-glow)]"
              : "border-dashed border-(--em-court-line) opacity-90",
            focus,
          ].join(" ")}
        >
          <PlusIcon size={16} />
          <span className="truncate">{label}</span>
        </button>
      );
    } else {
      const faded = won(slot < 2 ? 0 : 1) === false ? "opacity-50" : "";
      const name = (
        <>
          <span className="block truncate text-[19px] font-extrabold">{p.name}</span>
          {p.kind === "me" && <span className="block text-[13px] font-semibold text-(--em-sub)">you</span>}
        </>
      );
      inner = isFixed(draft, slot) ? (
        <span className={`block max-w-full text-center ${faded}`}>{name}</span>
      ) : (
        <button
          type="button"
          aria-label={`Clear ${p.name}`}
          onClick={() => onClearSlot(slot)}
          className={`flex min-h-11 max-w-full min-w-11 flex-col justify-center text-center ${faded} ${focus}`}
        >
          {name}
        </button>
      );
    }
    return (
      <div
        data-testid={`court-spot-${slot}`}
        className={`flex min-w-0 flex-1 items-center justify-center px-2 ${slot % 2 === 1 ? "border-l-2 border-(--em-court-line)" : ""}`}
      >
        {inner}
      </div>
    );
  };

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

  const line = scored ? resultLine(draft) : null;
  /** The winners' points first, in emerald at the end of the result line. */
  const score = w === 0 || w === 1 ? `${draft.scores[w]}–${draft.scores[w === 0 ? 1 : 0]}` : "";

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
            aria-label={`Change the score: ${teamNames(draft, 0, " and ")} ${draft.scores[0]}, ${teamNames(draft, 1, " and ")} ${draft.scores[1]}`}
            onClick={onChangeScore}
            className={`absolute ${fourIn ? "top-12" : "top-20"} left-1/2 flex h-[82px] w-[70px] -translate-x-1/2 flex-col justify-center rounded-[14px] border-2 border-(--em-court-line) bg-(--em-bg) ${focus}`}
          >
            {points(1)}
            <span aria-hidden="true" className="mx-2.5 h-0.5 bg-(--em-edge)" />
            {points(0)}
          </button>
        )}
      </div>
      {scored && (
        <>
          {line && (
            <p className="mt-1 text-center text-[22px] leading-[1.3] font-extrabold">
              {line.slice(0, line.length - score.length)}
              <span className="text-(--em-act-text)">{score}</span>
            </p>
          )}
          <p className="text-center text-[15px] text-(--em-sub)">
            {line ? "Tap a name or the score to change it" : "Scores can't be level. Tap the score to change it."}
          </p>
        </>
      )}
      {children}
    </>
  );
}
