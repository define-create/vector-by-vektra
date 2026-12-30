"use client";

// Six boxes for an emailed code (#54). The phone can offer the code from the
// email in one tap (one-time-code autofill puts the whole code in the first
// box), and pasting a whole code into any box fills them all. When the sixth
// digit is in, onComplete gets the code.

import { useEffect, useId, useRef } from "react";
import { FIELD_PROBLEM, FIELD_TYPING } from "@/components/Field";

const LENGTH = 6;

interface Props {
  digits: string[];
  onChange: (digits: string[]) => void;
  onComplete: (code: string) => void;
  disabled?: boolean;
  /** What is wrong with the code, in words: below the boxes, announced and read with them. */
  problem?: string | null;
  /** Each box's look, where the page has its own palette (Enter Match's). */
  boxClassName?: string;
}

/** A field's look, one digit wide. */
const BOX = "w-12 h-14 bg-card border border-line rounded-control text-center text-2xl font-semibold text-ink outline-none disabled:opacity-50";

export const emptyCode = (): string[] => Array(LENGTH).fill("");

export default function CodeBoxes({ digits, onChange, onComplete, disabled, problem, boxClassName }: Props) {
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const problemId = useId();
  const look = boxClassName ?? `${BOX} ${problem ? FIELD_PROBLEM : FIELD_TYPING}`;

  // A problem empties the boxes, so typing starts again in the first one.
  useEffect(() => {
    if (problem) inputs.current[0]?.focus();
  }, [problem]);

  /** Puts these digits in from box `from` onwards, and finishes when all six are in. */
  function fill(from: number, typed: string) {
    const next = [...digits];
    const clean = typed.replace(/\D/g, "").slice(0, LENGTH - from);
    if (!clean) {
      next[from] = "";
      onChange(next);
      return;
    }
    clean.split("").forEach((d, i) => (next[from + i] = d));
    onChange(next);

    const after = Math.min(from + clean.length, LENGTH - 1);
    inputs.current[after]?.focus();
    if (next.every((d) => d !== "")) onComplete(next.join(""));
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex justify-between gap-2">
        {digits.map((digit, i) => (
          <input
            key={i}
            ref={(el) => {
              inputs.current[i] = el;
            }}
            type="text"
            inputMode="numeric"
            autoComplete={i === 0 ? "one-time-code" : "off"}
            aria-label={`Digit ${i + 1}`}
            aria-invalid={problem ? true : undefined}
            aria-describedby={problem ? problemId : undefined}
            value={digit}
            disabled={disabled}
            autoFocus={i === 0}
            onChange={(e) => {
              const typed = e.target.value.replace(/\D/g, "");
              if (typed.length >= LENGTH) {
                fill(0, typed); // the phone autofilled the whole code
              } else if (digit && typed.length === 2) {
                fill(i, typed.replace(digit, "")); // typed over the digit already there
              } else {
                fill(i, typed);
              }
            }}
            onPaste={(e) => {
              e.preventDefault();
              fill(0, e.clipboardData.getData("text"));
            }}
            onKeyDown={(e) => {
              if (e.key === "Backspace" && !digits[i] && i > 0) inputs.current[i - 1]?.focus();
            }}
            className={look}
          />
        ))}
      </div>
      {problem && (
        <p id={problemId} role="alert" className="text-caption text-rose-400">
          {problem}
        </p>
      )}
    </div>
  );
}
