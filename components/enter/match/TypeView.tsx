"use client";

import { useEffect, useRef, useState } from "react";
import type { ReadMatch, Recorder } from "@/lib/enter/review";
import { errorBox, offButton, primaryButton, textLink } from "./ui";

/** What POST /api/matches/read answers. */
export interface Reading {
  matches: ReadMatch[];
  recorder: Recorder;
}

/**
 * Typing or dictating a whole round (#41). An AI service reads it into Match
 * cards, which the review then shows. Whatever goes wrong, the text stays.
 */
export default function TypeView({
  event,
  text,
  onText,
  onBack,
  onRead,
}: {
  /** Null for No Event, undefined while the default is loading. */
  event: string | null | undefined;
  text: string;
  onText: (text: string) => void;
  onBack: () => void;
  onRead: (reading: Reading) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [more, setMore] = useState(false);

  // Going back while it reads: the answer is no longer wanted.
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function read() {
    const abort = new AbortController();
    request.current = abort;
    setReading(true);
    setError(null);
    try {
      const res = await fetch("/api/matches/read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, event }),
        signal: abort.signal,
      });
      const data = (await res.json()) as Partial<Reading> & { message?: string };
      if (abort.signal.aborted) return;
      if (res.ok && data.matches && data.recorder) {
        onRead({ matches: data.matches, recorder: data.recorder });
        return;
      }
      setError(data.message ?? "Something went wrong. Please try again.");
    } catch {
      if (abort.signal.aborted) return;
      setError("This text wasn’t read. Check your connection and try again.");
    }
    setReading(false);
  }

  return (
    <>
      <div className="flex min-h-10 items-center gap-2.5">
        <button type="button" className={`${textLink} py-1.5 pr-1`} onClick={onBack}>
          ‹ Back
        </button>
        <h2 className="text-xl font-bold">Type a round</h2>
      </div>
      <textarea
        autoFocus
        aria-label="Round results"
        value={text}
        readOnly={reading}
        onChange={(e) => {
          onText(e.target.value);
          setError(null);
        }}
        placeholder={"Alex and Blake beat Casey and Drew 11-7\nwe lost to Evan and Finn 9-11, I played with Gray"}
        spellCheck={false}
        autoCorrect="off"
        className="min-h-[180px] w-full resize-y rounded-[14px] border-2 border-(--em-line) bg-(--em-soft) p-3 text-base leading-normal text-(--em-ink) placeholder:text-(--em-sub) placeholder:opacity-70"
      />
      <p className="text-[15px] text-(--em-sub)">
        Type it, or dictate with your keyboard’s microphone. One Match or many, any wording. “We” means you.
      </p>
      <div className="text-[15px] text-(--em-sub)">
        <p>
          Names are sent to an AI service to read this. Nothing is recorded until you check it and submit.{" "}
          <button type="button" className={textLink} aria-expanded={more} onClick={() => setMore(!more)}>
            {more ? "Less" : "More"}
          </button>
        </p>
        {more && (
          <p className="mt-2 rounded-xl border-2 border-(--em-line) px-3 py-2.5">
            Your text goes to Claude, an AI service by Anthropic, together with the names on this Event’s Roster and of
            the Players you played with or recorded in the last 30 days, so it can match what you typed to the right
            people. No emails, Ratings or past results are sent.
          </p>
        )}
      </div>
      {error && (
        <p role="alert" className={errorBox}>
          {error}
        </p>
      )}
      <div className="flex-1" />
      {text.trim() && !reading && event !== undefined ? (
        <button type="button" className={primaryButton} onClick={read}>
          Read Matches
        </button>
      ) : (
        <button type="button" className={offButton} disabled>
          {reading ? "Reading…" : "Read Matches"}
        </button>
      )}
    </>
  );
}
