import type { ReactNode } from "react";
import { STATUS_TAG_SHAPE } from "@/components/StatusTag";

/** What an Admin pill says about a state: good, to look at, bad, or bad and counted in a heading. */
export type AdminPillTone = "good" | "warning" | "bad" | "alarm";

const TONE: Record<AdminPillTone, string> = {
  good: "bg-emerald-900/30 text-win",
  warning: "bg-amber-900/30 text-warn",
  bad: "bg-rose-900/40 text-loss",
  alarm: "bg-danger text-white",
};

/**
 * A pill for a state in an Admin list or table ("Active", "Flagged", "failed"), in the status tag's
 * shape (docs/design.md). Admin keeps its own colours because it needs red ones, which the status
 * tag doesn't have; a plain fact is the status tag's Plain tone (#124).
 */
export function AdminPill({ tone, title, children }: { tone: AdminPillTone; title?: string; children: ReactNode }) {
  return (
    <span className={`${STATUS_TAG_SHAPE} ${TONE[tone]}`} title={title}>
      {children}
    </span>
  );
}
