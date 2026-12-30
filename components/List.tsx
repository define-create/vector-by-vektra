import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRightIcon } from "@/components/VectorIcons";

/**
 * A list in a card (docs/design.md): the card with hairline dividers between its rows. Every
 * screen draws its lists in cards with these.
 */
export function List({ className, labelledBy, children }: {
  /** The screen's spacing only (margins), never colours or sizes. */
  className?: string;
  /** The id of the words that name the list, such as the Label above it. */
  labelledBy?: string;
  children: ReactNode;
}) {
  return (
    <ul aria-labelledby={labelledBy} className={["card py-0 divide-y divide-hairline", className].filter(Boolean).join(" ")}>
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

/** A list whose rows are choices of one (docs/design.md): a radio group, named for screen readers. */
export function ChoiceList({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="radiogroup" aria-label={label}>
      <List>{children}</List>
    </div>
  );
}

/**
 * A row to choose one of a ChoiceList's rows (docs/design.md): the whole row is the choice, ending
 * in a round 22px mark, filled when chosen.
 */
export function ListChoice({ chosen, onChoose, children }: { chosen: boolean; onChoose: () => void; children: ReactNode }) {
  return (
    <li>
      <button type="button" role="radio" aria-checked={chosen} onClick={onChoose} className={`${ROW} w-full text-left`}>
        <span className="min-w-0 flex-1">{children}</span>
        <span
          aria-hidden
          className={`flex size-5.5 shrink-0 items-center justify-center rounded-full ${chosen ? "ring-2 ring-action" : "ring-1 ring-line"}`}
        >
          {chosen && <span className="size-2.5 rounded-full bg-action" />}
        </span>
      </button>
    </li>
  );
}
