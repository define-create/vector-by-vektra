import Link from "next/link";
import type { ButtonHTMLAttributes, ComponentProps } from "react";
import { XIcon } from "@/components/VectorIcons";

/**
 * Vector's buttons (docs/design.md). Every screen draws its buttons with these, so a change to
 * how a button looks is made here.
 */

export type ButtonKind = "main" | "secondary" | "quiet" | "destructive";

/** Disabled: a zinc-800 fill with zinc-600 words. Tailwind writes disabled: after active:, so it wins. */
const FILLED_DISABLED = "disabled:bg-raised disabled:text-disabled";

const COLOURS: Record<ButtonKind, string> = {
  main: `bg-action text-action-ink active:bg-emerald-600 ${FILLED_DISABLED}`,
  secondary: `bg-raised text-ink active:bg-pressed ${FILLED_DISABLED}`,
  quiet: "text-action-text active:text-emerald-500 disabled:text-disabled",
  destructive: `bg-danger text-white active:bg-rose-700 ${FILLED_DISABLED}`,
};

/**
 * Heights are minimums: words that need a second line make the button taller instead of spilling
 * out of it. A Small button is 36px tall, and reaches 4px further above and below for a 44px tap.
 */
const SMALL = "relative min-h-9 py-1.5 rounded-[10px] text-sm after:absolute after:inset-x-0 after:-inset-y-1";

function size(kind: ButtonKind, small: boolean): string {
  const quiet = kind === "quiet";
  if (small) return `${SMALL} ${quiet ? "px-1.5" : "px-3.5"}`;
  return quiet ? "min-h-11 py-2 px-1.5 rounded-control text-base" : "min-h-12 py-2 px-5 rounded-control text-base";
}

type Look = {
  kind: ButtonKind;
  small?: boolean;
  /** Full width, at the bottom of a form or sheet. Inline everywhere else. */
  full?: boolean;
  /** The screen's spacing only (margins, flex), never colours or sizes. */
  className?: string;
};

/** The classes for a button of this kind. */
export function buttonClass({ kind, small = false, full = false, className }: Look): string {
  return [
    "inline-flex items-center justify-center gap-2 text-center font-semibold disabled:cursor-not-allowed",
    size(kind, small),
    COLOURS[kind],
    full && "w-full",
    className,
  ]
    .filter(Boolean)
    .join(" ");
}

export function Button({
  kind, small, full, className, type = "button", ...rest
}: Look & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className">) {
  return <button type={type} {...rest} className={buttonClass({ kind, small, full, className })} />;
}

/** The round icon button: 40px, zinc-800, with a 20px zinc-200 icon and a name for screen readers. */
export function IconButton({
  label, className, type = "button", ...rest
}: { label: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      aria-label={label}
      {...rest}
      className={[
        "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-raised text-zinc-200 active:bg-pressed",
        "disabled:cursor-not-allowed disabled:text-disabled [&_svg]:size-5",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    />
  );
}

/**
 * The round close button of a sheet or notice: 32px, zinc-800, with an ✕ icon. It reaches 6px
 * further on each side for a 44px tap.
 */
export function CloseButton({ onClick, label = "Close", colours = "bg-raised text-zinc-200 active:bg-pressed" }: {
  onClick: () => void;
  /** Its name for screen readers. */
  label?: string;
  /** Enter Match's own colours, on its sheets. Every other screen keeps zinc-800. */
  colours?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full after:absolute after:-inset-1.5 ${colours}`}
    >
      <XIcon size={18} />
    </button>
  );
}

/** A link that looks like a button, for an action that opens another page. */
export function ButtonLink({
  kind, small, full, className, ...rest
}: Look & Omit<ComponentProps<typeof Link>, "className">) {
  return <Link {...rest} className={buttonClass({ kind, small, full, className })} />;
}
