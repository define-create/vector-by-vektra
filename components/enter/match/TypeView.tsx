"use client";

import { useEffect, useRef, useState } from "react";
import type { RecordingFor } from "@/lib/enter/draft";
import type { ReadMatch, Recorder } from "@/lib/enter/review";
import { typeHint } from "@/lib/enter/type-hint";
import { errorBox, offButton, primaryButton, textLink } from "./ui";

/** What POST /api/matches/read answers. */
export interface Reading {
  matches: ReadMatch[];
  recorder: Recorder;
}

/**
 * Typing a whole round, one Match per line (#41). It's read into Match cards,
 * which the review then shows. Whatever goes wrong, the text stays.
 */
export default function TypeView({
  event,
  recordingFor,
  text,
  onText,
  onBack,
  onRead,
}: {
  /** Null for No Event, undefined while the default is loading. */
  event: string | null | undefined;
  /** Only changes the hint. */
  recordingFor: RecordingFor;
  text: string;
  onText: (text: string) => void;
  onBack: () => void;
  onRead: (reading: Reading) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);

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
      <div className="grid min-h-[180px] rounded-[14px] border-2 border-(--em-line) bg-(--em-soft) text-base leading-normal">
        {/* Behind the text box, and as tall as the text: what's still to type on the last line. */}
        <div aria-hidden className="pointer-events-none p-3 break-words whitespace-pre-wrap [grid-area:1/1]">
          <span className="text-transparent">{text}</span>
          <span className="text-(--em-sub) opacity-70">{typeHint(text, recordingFor)}</span>
        </div>
        <textarea
          autoFocus
          aria-label="Round results"
          aria-describedby="type-format"
          value={text}
          readOnly={reading}
          onChange={(e) => {
            onText(e.target.value);
            setError(null);
          }}
          spellCheck={false}
          autoCorrect="off"
          autoCapitalize="off"
          className="resize-none overflow-hidden rounded-xl bg-transparent p-3 text-(--em-ink) [grid-area:1/1]"
        />
      </div>
      <p id="type-format" className="text-[15px] text-(--em-sub)">
        One Match per line: two names, “beat” or “lost to”, two names and the score. “Me” is you. Nothing is recorded
        until you check it and submit.
      </p>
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
