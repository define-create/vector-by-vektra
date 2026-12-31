import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRightIcon, type VectorIcon } from "@/components/VectorIcons";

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
 * chevron. Given covered, its link is a ListRowLink inside it, which covers the whole row, so
 * another link can sit beside it rather than inside it (#140); it ends in a chevron too.
 */
export function ListRow({ href, onClick, covered, children }: {
  href?: string;
  onClick?: () => void;
  covered?: boolean;
  children: ReactNode;
}) {
  const inside = (
    <>
      <span className="min-w-0 flex-1">{children}</span>
      <ChevronRightIcon className="shrink-0 text-meta" />
    </>
  );
  if (covered) return <li className={`relative ${ROW}`}>{inside}</li>;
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

/**
 * A row that opens a page, with its icon (20px zinc-400), its name (15px semibold) and a line in
 * Caption saying what it is: Start's ways in, and a New Player's Played here before? (#126, #142).
 */
export function IconLinkRow({ href, Icon, name, line }: { href: string; Icon: VectorIcon; name: string; line: string }) {
  return (
    <ListRow href={href}>
      <span className="flex items-center gap-3.5">
        <Icon className="shrink-0 text-meta" />
        <span className="flex flex-col">
          <span className="text-[15px] leading-5 font-semibold text-ink">{name}</span>{" "}
          <span className="text-caption text-meta">{line}</span>
        </span>
      </span>
    </ListRow>
  );
}

/**
 * A covered ListRow's link: it opens its page from anywhere on the row, from its ::after, and the
 * keyboard's focus ring goes round the whole row. A link beside it that is `relative` sits above
 * it, so a tap there opens that link instead.
 */
export function ListRowLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="block outline-none after:absolute after:inset-0 after:rounded-control focus-visible:after:outline-2 focus-visible:after:outline-action-text"
    >
      {children}
    </Link>
  );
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
