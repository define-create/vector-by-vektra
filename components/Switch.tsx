"use client";

/** Its name for screen readers: its own words, or the id of words beside it. */
type Name = { label: string; labelledBy?: never } | { labelledBy: string; label?: never };

/**
 * A switch (docs/design.md): every on/off setting. 48 × 28, emerald-500 when on and zinc-700 when
 * off, with a white knob. Screen readers hear it as a switch. It reaches 8px further on each side
 * for a 44px tap.
 */
export function Switch({ checked, onChange, disabled, label, labelledBy, className }: Name & {
  checked: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
  /** The screen's spacing only (margins), never colours or sizes. */
  className?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-labelledby={labelledBy}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={[
        "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors",
        "after:absolute after:-inset-2 disabled:cursor-not-allowed disabled:opacity-50",
        checked ? "bg-action" : "bg-zinc-700",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <span
        aria-hidden="true"
        className={`h-6 w-6 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-5" : "translate-x-0"}`}
      />
    </button>
  );
}
