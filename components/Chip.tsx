import type { ButtonHTMLAttributes } from "react";
import { CheckIcon } from "@/components/VectorIcons";

const LOOK = {
  idle: "bg-raised text-zinc-200 active:bg-pressed",
  /** Picked: emerald-500 at 14%, emerald-400 words and a 1px emerald-500 edge. */
  picked: "bg-action/14 text-action-text ring-1 ring-inset ring-action",
};

/**
 * A chip (docs/design.md): a 36px pill for picking Players, or Badges. Given picked, it shows
 * whether it is picked, to screen readers too, with a check; without it, tapping it adds
 * someone. It reaches 4px further above and below for a 44px tap.
 */
export function Chip({ picked, className, type = "button", children, ...rest }: {
  picked?: boolean;
  /** The screen's spacing only (margins, flex), never colours or sizes. */
  className?: string;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className">) {
  return (
    <button
      type={type}
      aria-pressed={picked}
      {...rest}
      className={[
        "relative inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-small",
        "after:absolute after:inset-x-0 after:-inset-y-1 disabled:cursor-not-allowed disabled:opacity-50",
        picked ? LOOK.picked : LOOK.idle,
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {picked && <CheckIcon size={16} />}
      {children}
    </button>
  );
}
