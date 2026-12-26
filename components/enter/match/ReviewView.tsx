"use client";

import { useState } from "react";
import MatchCard from "./MatchCard";
import PlayerPicker, { type Choices } from "./PlayerPicker";
import ScoreSheet from "./ScoreSheet";
import Sheet from "./Sheet";
import type { Reading } from "./TypeView";
import { useDuplicateCheck } from "./useDuplicateCheck";
import { useLeaveGuard } from "./useLeaveGuard";
import { PinIcon, amberButton, errorBox, ghostButton, offButton, primaryButton, textLink } from "./ui";
import type { EarlierMatchSummary } from "@/lib/duplicate-warning";
import { othersIn, resultLine, teamNames, toBatchMatch, type DraftPlayer, type Team } from "@/lib/enter/draft";
import {
  addMatch,
  asDraft,
  choosePlayer,
  fillNextSlot,
  firstProblemCard,
  isKept,
  keep,
  liveCards,
  matchesText,
  newNames,
  noteEarlier,
  problemsOf,
  refuse,
  setCardScore,
  setDropped,
  setEvent,
  startReview,
  submitState,
  takenIn,
} from "@/lib/enter/review";
import { problemText, type BatchProblem, type NewPlayer } from "@/lib/services/match-batch";
import { deviceTimeZone } from "@/lib/time/club-day";
import { slidesTitleFor } from "./FirstSlides";

export interface SavedBatch {
  line: string;
  event: string | null;
  matchesToday: number | null;
  newPlayers: NewPlayer[];
  /** The Club this first Match started (#83), or null. */
  clubStarted: StartedClub | null;
  /** The Players of the saved Matches other than the Recorder, for the Join link's line (#101). */
  others: string[];
  /** The Recorder's Matches left to a Rating, these counted: while some are, Done opens the slides (#102). */
  matchesToRating: number;
  /** Slide 1's title: "Your first Match is in", "Your Match is in" or "Your Matches are in". */
  slidesTitle: string;
}


/** A Club started by recording a first Match (#83). */
export interface StartedClub {
  id: string;
  name: string;
}

interface SaveReply {
  error?: string;
  message?: string;
  event?: string | null;
  eventMatchesToday?: number | null;
  newPlayers?: NewPlayer[];
  clubStarted?: StartedClub | null;
  matchesToRating?: number;
  recorderFirstMatch?: boolean;
  duplicates?: { index: number; sameAsIndex?: number; existing?: EarlierMatchSummary }[];
  problems?: BatchProblem[];
  /** With "not_your_match": the Matches this Account may not record. */
  matches?: unknown[];
}

/** What the server refused about single Matches, or null when it's about the whole batch. */
function refusalsIn(data: SaveReply) {
  if (data.duplicates?.length) return data.duplicates;
  if (data.problems?.length) {
    return data.problems.map(({ index, problem, name }) => ({ index, text: problemText(problem, 0, 1, name) }));
  }
  if (data.error === "not_your_match" && data.matches?.length) {
    return (data.matches as number[]).map((index) => ({ index, text: "You didn’t play in this Match" }));
  }
  return null;
}

/**
 * Checking the Matches read from a text before they're submitted together
 * (#41). The rules are in lib/enter/review.ts: this draws them, saves the
 * batch, and asks before anything unsubmitted is left behind.
 */
export default function ReviewView({
  reading,
  text,
  event,
  choices,
  onEvent,
  onLeave,
  onSaved,
  onAddEmail,
}: {
  reading: Reading;
  text: string;
  /** Null for No Event. */
  event: string | null | undefined;
  choices: Choices;
  /** Opens the Event sheet: the Event is changed once for the whole batch. */
  onEvent: () => void;
  onLeave: () => void;
  onSaved: (saved: SavedBatch) => void;
  /** For a Guest: adding an email lifts the Guest limit (#63). */
  onAddEmail?: () => void;
}) {
  const [review, setReview] = useState(() => startReview(reading.matches, reading.recorder, event));
  const [showText, setShowText] = useState(false);
  const [picking, setPicking] = useState<{ id: number; slot: number; startAtNew?: boolean } | null>(null);
  const [scoring, setScoring] = useState<{ id: number; team: Team } | null>(null);
  const [leaving, setLeaving] = useState<{ carryOn: (() => void) | null } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The Guest limit refused the round (#62). */
  const [limitHit, setLimitHit] = useState(false);

  if (review.event !== event) setReview((r) => setEvent(r, event));
  useDuplicateCheck(review, (found) => setReview((r) => noteEarlier(r, found)));

  const live = liveCards(review);
  const state = submitState(review);
  const cardOf = (id: number) => review.cards.find((c) => c.id === id)!;
  const pool = [...choices.roster, ...newNames(review), ...choices.recent];

  useLeaveGuard(live.length > 0 && !submitting, (carryOn) => setLeaving({ carryOn }));

  function goTo(id: number | null) {
    const card = id === null ? null : document.getElementById(`match-${id}`);
    card?.scrollIntoView?.({ behavior: "smooth", block: "center" });
    card?.focus({ preventScroll: true });
  }

  async function submit() {
    if (submitting || event === undefined || state.kind !== "ready") return;
    setSubmitting(true);
    setError(null);
    try {
      const drafts = live.map(asDraft);
      const res = await fetch("/api/matches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          event,
          timeZone: deviceTimeZone(),
          matches: live.map((c) => toBatchMatch(asDraft(c), isKept(review, c))),
        }),
      });
      const data = (await res.json()) as SaveReply;
      if (res.ok) {
        onSaved({
          line: drafts.length === 1 ? resultLine(drafts[0]!)! : `${matchesText(drafts.length)} saved`,
          event: data.event === undefined ? event : data.event,
          matchesToday: data.eventMatchesToday ?? null,
          newPlayers: data.newPlayers ?? [],
          clubStarted: data.clubStarted ?? null,
          others: othersIn(drafts),
          matchesToRating: data.matchesToRating ?? 0,
          slidesTitle: slidesTitleFor(drafts.length, data.recorderFirstMatch === true),
        });
        return;
      }
      const refusals = refusalsIn(data);
      if (refusals) {
        const next = refuse(review, refusals);
        setReview(next);
        goTo(firstProblemCard(next));
      } else {
        setError(data.message ?? data.error ?? "Something went wrong");
        setLimitHit(data.error === "guest_limit");
      }
    } catch {
      setError("Network error — please try again");
    }
    setSubmitting(false);
  }

  const picked = (player: DraftPlayer) => {
    setReview((r) => choosePlayer(r, picking!.id, picking!.slot, player));
    setPicking(null);
  };
  /** Closes once both scores are in, after moving to the other Team by itself. */
  const scored = (score: number) => {
    const { id, team } = scoring!;
    const other: Team = team === 0 ? 1 : 0;
    setReview((r) => setCardScore(r, id, team, score));
    setScoring(cardOf(id).scores[other] === null ? { id, team: other } : null);
  };

  return (
    <>
      <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-3.5 pt-2 pb-3 leading-tight">
        <div className="flex min-h-10 items-center gap-2.5">
          <button
            type="button"
            className={`${textLink} py-1.5 pr-1`}
            onClick={() => (live.length > 0 ? setLeaving({ carryOn: null }) : onLeave())}
          >
            ‹ Back
          </button>
          <h2 className="text-xl font-bold">{live.length === 1 ? "Check your Match" : `Check ${matchesText(live.length)}`}</h2>
        </div>
        <div className="-mt-2 flex items-center justify-between gap-3 text-[15px]">
          <button
            type="button"
            onClick={onEvent}
            aria-label={`Event: ${event ?? "No Event"}. Change Event`}
            className="flex min-h-10 min-w-0 items-center gap-1.5 font-semibold whitespace-nowrap"
          >
            <PinIcon />
            <span className="truncate">{event ?? "No Event"}</span>
            <span aria-hidden="true">▾</span>
          </button>
          <button
            type="button"
            className={`${textLink} flex-none py-1.5`}
            aria-expanded={showText}
            onClick={() => setShowText(!showText)}
          >
            {showText ? "Hide text" : "Show text"}
          </button>
        </div>
        {showText && (
          <p
            data-testid="source-text"
            className="rounded-xl border-2 border-(--em-line) px-3 py-2.5 text-[15px] leading-normal break-words whitespace-pre-wrap"
          >
            {text}
          </p>
        )}

        {review.cards.map((card) =>
          card.dropped ? (
            <div
              key={card.id}
              className="flex items-center justify-between border-t-2 border-(--em-soft) pt-3 text-[15px] text-(--em-sub)"
            >
              <span>Match {card.id} dropped</span>
              <button
                type="button"
                className={`${textLink} py-1.5`}
                aria-label={`Undo dropping Match ${card.id}`}
                onClick={() => setReview((r) => setDropped(r, card.id, false))}
              >
                Undo
              </button>
            </div>
          ) : (
            <MatchCard
              key={card.id}
              card={card}
              problems={problemsOf(review, card)}
              kept={isKept(review, card)}
              pool={pool}
              isTaken={takenIn(review, card.id)}
              onName={(slot, startAtNew) => setPicking({ id: card.id, slot, startAtNew })}
              onPick={(slot, player) => setReview((r) => choosePlayer(r, card.id, slot, player))}
              onFill={(player) => setReview((r) => fillNextSlot(r, card.id, player))}
              onScoreBox={(team) => setScoring({ id: card.id, team })}
              onScore={(team, score) => setReview((r) => setCardScore(r, card.id, team, score))}
              onKeep={() => setReview((r) => keep(r, card.id))}
              onDrop={() => setReview((r) => setDropped(r, card.id, true))}
            />
          ),
        )}
        <button
          type="button"
          className="rounded-xl border-2 border-dashed border-(--em-line) py-3 text-center font-semibold text-(--em-act-text)"
          onClick={() => setReview(addMatch)}
        >
          + Add a Match
        </button>
      </div>

      <div className="grid gap-3 px-3.5 pt-2 pb-3">
        {error && (
          <p role="alert" className={errorBox}>
            {error}
          </p>
        )}
        {error && limitHit && onAddEmail && (
          <button type="button" className={ghostButton} onClick={onAddEmail}>
            Add your email
          </button>
        )}
        {submitting || state.kind === "none" || (state.kind === "ready" && event === undefined) ? (
          <button type="button" className={offButton} disabled>
            {submitting ? "Saving…" : state.label}
          </button>
        ) : state.kind === "ready" ? (
          <button type="button" className={primaryButton} onClick={submit}>
            {state.label}
          </button>
        ) : (
          <button
            type="button"
            className={state.kind === "fix" ? amberButton : `${offButton} !cursor-pointer`}
            onClick={() => goTo(firstProblemCard(review))}
          >
            {state.label}
          </button>
        )}
      </div>

      {picking && (
        <PlayerPicker
          name={cardOf(picking.id).names[picking.slot]!}
          choices={{ roster: choices.roster, recent: [...newNames(review), ...choices.recent] }}
          isTaken={takenIn(review, picking.id)}
          startAtNew={picking.startAtNew}
          onPick={picked}
          onClose={() => setPicking(null)}
        />
      )}
      {scoring && (
        <ScoreSheet
          key={scoring.team}
          team={teamNames(asDraft(cardOf(scoring.id)), scoring.team)}
          onScore={scored}
          onClose={() => setScoring(null)}
        />
      )}
      {leaving && (
        <Sheet title={`Discard ${matchesText(live.length)}?`} closeLabel={null} onClose={() => setLeaving(null)}>
          <p className="text-[15px]">{live.length === 1 ? "It hasn’t" : "They haven’t"} been submitted.</p>
          <button type="button" className={amberButton} onClick={leaving.carryOn ?? onLeave}>
            Discard
          </button>
          <button type="button" className={ghostButton} onClick={() => setLeaving(null)}>
            Keep checking
          </button>
        </Sheet>
      )}
    </>
  );
}
