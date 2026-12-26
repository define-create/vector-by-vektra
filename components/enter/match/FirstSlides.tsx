"use client";

// Three short slides at a New Player's first Done on a Saved screen (#102):
// what Vector becomes as they keep playing, told from their own Match. Shown
// once on a phone; Close leaves for Home at any point.

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { NEW_PLAYER_MATCHES } from "@/lib/new-player";
import { CheckIcon, focus, ghostButton, primaryButton } from "./ui";

const WORDS = ["One", "Two", "Three", "Four", "Five"];

/** "Four more Matches to your Rating". */
function matchesLeftText(left: number): string {
  const count = WORDS[left - 1] ?? String(left);
  return `${count} more ${left === 1 ? "Match" : "Matches"} to your Rating`;
}

/** Slide 1's title, for the Matches just saved (#102). */
export function slidesTitleFor(saved: number, firstMatch: boolean): string {
  if (saved > 1) return "Your Matches are in";
  return firstMatch ? "Your first Match is in" : "Your Match is in";
}

const HOME = "/command";
const LAST = 2;
const STEPS = Array.from({ length: LAST + 1 }, (_, i) => i);

export default function FirstSlides({
  title: firstTitle,
  line,
  clubName,
  event,
  matchesToRating,
  onRecordAnother,
}: {
  /** Slide 1's title, "Your first Match is in" or as it fits the Matches saved. */
  title: string;
  /** The result just saved, "Sam & Jordan beat Riley & Casey 11–7". */
  line: string;
  /** The name of the Club this Match started, or null. */
  clubName: string | null;
  /** The Event the Match went under; null for No Event. */
  event: string | null;
  matchesToRating: number;
  onRecordAnother: () => void;
}) {
  const [step, setStep] = useState(0);
  /** Each slide's heading takes the focus, so a screen reader reads the new slide. */
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), [step]);
  const title = "text-[26px] leading-tight font-semibold outline-none";

  return (
    <section aria-label="What comes next" className="flex flex-1 flex-col pt-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-(--em-sub)">
          {step + 1} of {LAST + 1}
        </p>
        <Link href={HOME} className={`px-2.5 py-2.5 text-[15px] text-(--em-sub) ${focus}`}>
          Close
        </Link>
      </div>

      {step === 0 && (
        <div className="mt-12 grid justify-items-center gap-4 text-center">
          <div className="grid h-[72px] w-[72px] place-items-center rounded-full bg-(--em-won) text-(--em-won-ink)">
            <CheckIcon />
          </div>
          <h2 ref={heading} tabIndex={-1} className={title}>
            {firstTitle}
          </h2>
          <p className="text-lg font-semibold text-balance">{line}</p>
          {clubName && (
            <p className="mt-2 text-base text-balance text-(--em-sub)">
              You started {clubName}. Every Match you record adds to it.
            </p>
          )}
        </div>
      )}

      {step === 1 && (
        <div className="mt-10 grid gap-4">
          <div aria-hidden="true" className="rounded-2xl border border-(--em-line) bg-(--em-soft) p-5">
            <p className="text-sm text-(--em-sub)">Rating</p>
            <p className="mt-1 mb-3 text-[34px] font-semibold">?</p>
            <svg viewBox="0 0 300 80" className="h-20 w-full">
              <polyline points="0,60 60,52 120,56 180,38 240,30 300,22" fill="none" stroke="var(--em-act)" strokeWidth="3" />
            </svg>
          </div>
          <h2 ref={heading} tabIndex={-1} className={`mt-3 ${title}`}>
            {matchesLeftText(matchesToRating)}
          </h2>
          <p className="text-base text-(--em-sub)">
            After {NEW_PLAYER_MATCHES} Matches, Home shows your Rating, your Form, and what&apos;s driving them.
          </p>
        </div>
      )}

      {step === 2 && (
        <div className="mt-10 grid gap-4">
          <div
            aria-hidden="true"
            className="flex h-[200px] items-end justify-center gap-2 rounded-2xl border border-(--em-line) bg-(--em-soft) px-4 pt-5"
          >
            <div className="grid h-[70px] w-[90px] justify-items-center rounded-t-md bg-(--em-line) pt-1.5 font-semibold text-(--em-bg)">2</div>
            <div className="grid h-[110px] w-[90px] justify-items-center rounded-t-md bg-(--em-act) pt-1.5 font-bold text-(--em-act-ink)">1</div>
            <div className="grid h-[50px] w-[90px] justify-items-center rounded-t-md border-2 border-b-0 border-(--em-line) pt-1.5 font-semibold">3</div>
          </div>
          <h2 ref={heading} tabIndex={-1} className={`mt-3 ${title}`}>
            Play an Event, earn a Podium
          </h2>
          <p className="text-base text-(--em-sub)">
            {event
              ? `Today's Matches all go under one Event, ${event}. See its Leaderboard and Podium in Stats › Events.`
              : "Put today's Matches under one Event to see its Leaderboard and Podium in Stats › Events."}
          </p>
        </div>
      )}

      <div className="flex-1" />
      <div aria-hidden="true" className="mb-5 flex justify-center gap-2">
        {STEPS.map((i) => (
          <span key={i} className={`h-1.5 rounded-full ${i === step ? "w-5 bg-(--em-ink)" : "w-1.5 bg-(--em-line)"}`} />
        ))}
      </div>
      {step < LAST ? (
        <div className="flex gap-2.5">
          {step > 0 && (
            <button type="button" className={`${ghostButton} flex-1`} onClick={() => setStep(step - 1)}>
              Back
            </button>
          )}
          <button type="button" className={`${primaryButton} flex-[2]`} onClick={() => setStep(step + 1)}>
            Next
          </button>
        </div>
      ) : (
        <div className="grid gap-2.5">
          <button type="button" className={primaryButton} onClick={onRecordAnother}>
            Record another Match
          </button>
          <Link href={HOME} className={ghostButton}>
            Go to Home
          </Link>
        </div>
      )}
    </section>
  );
}
