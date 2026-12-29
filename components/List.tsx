import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRightIcon } from "@/components/VectorIcons";

/**
 * A list in a card (docs/design.md): the card with hairline dividers between its rows. Every
 * screen draws its lists in cards with these.
 */
export function List({ label, className, children }: {
  /** The list's name for screen readers, where the screen has no heading for it. */
  label?: string;
  /** The screen's spacing only (margins), never colours or sizes. */
  className?: string;
  children: ReactNode;
}) {
  return (
    <ul aria-label={label} className={["card py-0 divide-y divide-white/6", className].filter(Boolean).join(" ")}>
      {children}
    </ul>
  );
}

const ROW = "flex min-h-13 items-center gap-3 py-2";

/** A row, at least 52px tall. Given href, the whole row opens it and ends in a chevron. */
export function ListRow({ href, children }: { href?: string; children: ReactNode }) {
  if (!href) return <li className={ROW}>{children}</li>;
  return (
    <li>
      <Link href={href} className={ROW}>
        <span className="min-w-0 flex-1">{children}</span>
        <ChevronRightIcon className="shrink-0 text-meta" />
      </Link>
    </li>
  );
}
