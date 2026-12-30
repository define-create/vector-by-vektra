/** Each row's line widths, so the stand-ins look like names and details, not bars. */
const WIDTHS = ["w-[70%]", "w-[85%]", "w-[60%]"];
const DETAIL_WIDTHS = ["w-[45%]", "w-[60%]", "w-[35%]"];

/**
 * Loading (docs/design.md): zinc-800 shapes stand in for a list's rows while it loads, instead of
 * words or a spinner. Each row is a circle and two lines, in a card. Screen readers hear the label.
 */
export function LoadingRows({ label, rows = 3, className }: {
  /** What is loading, for screen readers: "Loading the Event". */
  label: string;
  rows?: number;
  /** The screen's spacing only (margins), never colours or sizes. */
  className?: string;
}) {
  return (
    <div role="status" aria-label={label} aria-busy="true" className={["card p-0 motion-safe:animate-pulse", className].filter(Boolean).join(" ")}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} data-row className={`flex items-center gap-3 px-4 py-3 ${i > 0 ? "shadow-[inset_0_1px_0_var(--color-hairline)]" : ""}`}>
          <span className="size-8.5 shrink-0 rounded-full bg-raised" />
          <span className="flex flex-1 flex-col gap-1.5">
            <span className={`h-3 rounded-full bg-raised ${WIDTHS[i % WIDTHS.length]}`} />
            <span className={`h-2.5 rounded-full bg-raised ${DETAIL_WIDTHS[i % DETAIL_WIDTHS.length]}`} />
          </span>
        </div>
      ))}
    </div>
  );
}
