import type { ReactNode } from "react";

/**
 * A pill for a state in an Admin list or table ("Active", "Flagged", "failed"): the status tag's
 * 22px height and 13px semibold words (docs/design.md), in the colours the caller gives it. Admin
 * needs a red one, which the status tag doesn't have (#124).
 */
export function AdminPill({ colours, title, children }: { colours: string; title?: string; children: ReactNode }) {
  return (
    <span className={`inline-flex h-5.5 shrink-0 items-center rounded-full px-2 text-caption font-semibold ${colours}`} title={title}>
      {children}
    </span>
  );
}
