import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRightIcon } from "@/components/VectorIcons";

/**
 * A list in a card (docs/design.md): the card with hairline dividers between its rows. Every
 * screen draws its lists in cards with these.
 */
export function List({ className, children }: {
  /** The screen's spacing only (margins), never colours or sizes. */
  className?: string;
  children: ReactNode;
}) {
  return (
    <ul className={["card py-0 divide-y divide-hairline", className].filter(Boolean).join(" ")}>
      {children}
    </ul>
  );
}

const ROW = "flex min-h-13 items-center gap-3 py-2";

/**
 * A row, at least 52px tall. Given href, the whole row opens that page; given onClick, the whole
 * row is a button that opens something on this screen, such as a sheet. Either way it ends in a
 * chevron.
 */
export function ListRow({ href, onClick, children }: { href?: string; onClick?: () => void; children: ReactNode }) {
  const inside = (
    <>
      <span className="min-w-0 flex-1">{children}</span>
      <ChevronRightIcon className="shrink-0 text-meta" />
    </>
  );
  if (href) {
    return (
      <li>
        <Link href={href} className={ROW}>
          {inside}
        </Link>
      </li>
    );
  }
  if (onClick) {
    return (
      <li>
        <button type="button" onClick={onClick} className={`${ROW} w-full text-left`}>
          {inside}
        </button>
      </li>
    );
  }
  return <li className={ROW}>{children}</li>;
}
