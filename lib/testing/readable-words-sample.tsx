// For tests only: the readable-words check's own test runs the check on this file. Each line
// below makes one mistake, except the disabled button, whose zinc-600 is allowed. It is never drawn.

import { Wordmark } from "@/components/Wordmark";

export function ReadableWordsSample() {
  return (
    <div>
      <p className="text-xs">Too small</p>
      <p className="text-[11px]">Too small</p>
      <p className="text-[12px]">Too small: 12px is for labels, written text-label</p>
      <p className="text-[0.7rem]">Too small</p>
      <p className="text-xs/5">Too small</p>
      <p className="text-zinc-500">Too faint</p>
      <p className="text-zinc-600">Too faint</p>
      <p className="text-disabled">Too faint: the disabled colour on words that are not disabled</p>
      <input className="placeholder:text-zinc-600" />
      <button className="disabled:text-zinc-600 disabled:text-disabled" disabled>Allowed</button>
      <span style={{ fontSize: 10 }}>Too small</span>
      <span style={{ fontSize: "11px" }}>Too small</span>
      <svg>
        <text fontSize={10}>Too small</text>
        <text fill="#71717a">Too faint</text>
      </svg>
      <Wordmark size={12} />
    </div>
  );
}
