import type { ReactNode } from "react";

/** What a status tag says about a state: good news, something to look at, or just a fact. */
export type StatusTone = "good" | "warning" | "plain";

const TONE: Record<StatusTone, string> = {
  good: "bg-action/14 text-action-text",
  warning: "bg-amber-400/14 text-warn",
  plain: "bg-raised text-sub",
};

/** The status tag's shape, which Admin's pills share (#124). */
export const STATUS_TAG_SHAPE = "inline-flex h-5.5 shrink-0 items-center rounded-full px-2 text-caption font-semibold";

/**
 * A status tag (docs/design.md): a 22px pill beside words, for a state, with 13px semibold words
 * and 8px at each side. Good is emerald ("Above Club average"), Warning amber ("Disputed"), and
 * Plain zinc-800 with zinc-300 words ("Unclaimed").
 */
export function StatusTag({ tone = "plain", children }: { tone?: StatusTone; children: ReactNode }) {
  return (
    <span className={`${STATUS_TAG_SHAPE} ${TONE[tone]}`}>
      {children}
    </span>
  );
}
