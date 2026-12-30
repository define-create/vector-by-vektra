import type { ReactNode } from "react";

/**
 * A status tag (docs/design.md): a 22px pill beside words, for a state, with 13px semibold words
 * and 8px at each side. This is the Plain one: zinc-800 with zinc-300 words, such as "Unclaimed".
 */
export function StatusTag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-5.5 shrink-0 items-center rounded-full bg-raised px-2 text-caption font-semibold text-sub">
      {children}
    </span>
  );
}
