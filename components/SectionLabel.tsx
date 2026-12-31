import type { ReactNode } from "react";
import { ButtonLink } from "@/components/Button";

/**
 * A section's label (the Label style, zinc-400), 10px above what it names, with any quiet Small
 * action at its end, such as Recent Matches' "See all" (#138) or the last Event's "See it" (#142).
 * The id lets the section or its list be named by it.
 */
export function SectionLabel({ id, action, children }: {
  id: string;
  action?: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <div className="mb-2.5 flex items-center justify-between gap-3">
      <p id={id} className="text-label text-meta">
        {children}
      </p>
      {action && (
        <ButtonLink href={action.href} kind="quiet" small className="-my-2.5">
          {action.label}
        </ButtonLink>
      )}
    </div>
  );
}
