"use client";

import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";

/**
 * The segmented control (docs/design.md): how a page shows tabs inside itself, such as the Stats
 * tabs. The track is zinc-900, with 3px inside and 13px corners. Each segment is 36px tall, with
 * 10px corners and 14px semibold words, and reaches 4px further above and below for a 44px tap.
 * The chosen segment is zinc-700 with zinc-50 words; the others have zinc-400 words.
 *
 * Screen readers hear a list of tabs with the chosen one marked, and the content below is named by
 * it. Tab reaches the chosen tab only; the arrow keys, Home and End move between tabs and pick one.
 */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
  panelClassName,
  children,
}: {
  /** The tabs' name for screen readers: the page they belong to. */
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** Where the track sits on the screen (its margins, and not shrinking in a column), never colours or sizes. */
  className?: string;
  /** The screen's layout for the content below, such as how it fills and scrolls. */
  panelClassName?: string;
  /** The chosen tab's content. */
  children: ReactNode;
}) {
  const id = useId();
  const tabId = (tab: T) => `${id}-tab-${tab}`;
  const panelId = `${id}-panel`;
  const tabs = useRef(new Map<T, HTMLButtonElement>());

  function pickAndFocus(tab: T) {
    onChange(tab);
    tabs.current.get(tab)?.focus();
  }

  /** Arrow keys go to the next tab, round from one end to the other; Home and End to the first and last. */
  function moveFrom(index: number, e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey) return; // Alt+Left is the browser's Back
    const last = options.length - 1;
    const nextIndex = { ArrowRight: index === last ? 0 : index + 1, ArrowLeft: index === 0 ? last : index - 1, Home: 0, End: last }[e.key];
    if (nextIndex === undefined) return;
    e.preventDefault();
    pickAndFocus(options[nextIndex].value);
  }

  return (
    <>
      <div role="tablist" aria-label={label} className={["flex gap-0.5 rounded-[13px] bg-card p-[3px]", className].filter(Boolean).join(" ")}>
        {options.map((option, index) => {
          const chosen = option.value === value;
          return (
            <button
              key={option.value}
              ref={(el) => {
                if (el) tabs.current.set(option.value, el);
                else tabs.current.delete(option.value);
              }}
              type="button"
              role="tab"
              id={tabId(option.value)}
              aria-selected={chosen}
              aria-controls={panelId}
              tabIndex={chosen ? 0 : -1}
              onClick={() => onChange(option.value)}
              onKeyDown={(e) => moveFrom(index, e)}
              className={[
                "relative h-9 flex-1 rounded-[10px] text-small font-semibold transition-colors",
                "after:absolute after:inset-x-0 after:-inset-y-1",
                chosen ? "bg-pressed text-ink" : "text-meta",
              ].join(" ")}
            >
              {option.label}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={panelId} aria-labelledby={tabId(value)} className={panelClassName}>
        {children}
      </div>
    </>
  );
}
