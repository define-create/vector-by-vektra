// For tests only: the readable-words check's own test runs the check on this file, which makes
// each mistake once, and a disabled control's zinc-600 that is allowed. It is never drawn.

import { Wordmark } from "@/components/Wordmark";

export function ReadableWordsSample() {
  return (
    <div>
      <p className="text-xs">Too small</p>
      <p className="text-[11px]">Too small</p>
      <p className="text-zinc-500">Too faint</p>
      <input className="placeholder:text-zinc-600" />
      <button className="disabled:text-zinc-600" disabled>Allowed</button>
      <span style={{ fontSize: 10 }}>Too small</span>
      <Wordmark size={12} />
    </div>
  );
}
