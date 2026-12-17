"use client";

import { useState } from "react";
import MatchTextInput from "@/components/MatchTextInput";
import { parseMatchText, type ParsedMatch } from "@/lib/import/parse-match";
import { ghostButton, offButton, primaryButton, textLink } from "./ui";

/**
 * Typing a Match, for now: today's text mode, opened by the Type-or-photo
 * button. The Type ticket of spec #15 replaces it.
 */
export default function TypeView({
  othersMode,
  onBack,
  onRead,
}: {
  othersMode: boolean;
  onBack: () => void;
  /** Fills the screen from the parsed Match; resolves once it's done. */
  onRead: (match: ParsedMatch) => Promise<void>;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);

  async function read() {
    const result = parseMatchText(text);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setReading(true);
    try {
      await onRead(result.match);
    } finally {
      setReading(false);
    }
  }

  return (
    <>
      <div className="flex min-h-10 items-center gap-2.5">
        <button type="button" className={`${textLink} py-1.5 pr-1`} onClick={onBack}>
          ‹ Back
        </button>
        <b className="text-xl">Type a Match</b>
      </div>
      <p className="text-[15px] text-(--em-sub)">
        {othersMode
          ? "e.g. John & Mike defeated Sam & Taylor 11-7"
          : "e.g. me & Mike defeated Sam & Taylor 11-7"}
      </p>
      <MatchTextInput
        value={text}
        onChange={(v) => {
          setText(v);
          setError(null);
        }}
        adminMode={othersMode}
      />
      {error && <p className="rounded-xl border-2 border-(--em-lost) px-3 py-2 text-[15px] font-semibold">{error}</p>}
      <div className="flex-1" />
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className={ghostButton} onClick={onBack}>
          Cancel
        </button>
        {text.trim() && !reading ? (
          <button type="button" className={primaryButton} onClick={read}>
            OK
          </button>
        ) : (
          <button type="button" className={offButton} disabled>
            {reading ? "Reading…" : "OK"}
          </button>
        )}
      </div>
    </>
  );
}
