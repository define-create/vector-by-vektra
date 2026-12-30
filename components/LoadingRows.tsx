/** Each row's line widths, so the stand-ins look like names and details, not bars. */
const WIDTHS = ["w-[70%]", "w-[85%]", "w-[60%]"];
const DETAIL_WIDTHS = ["w-[45%]", "w-[60%]", "w-[35%]"];

/**
 * Loading (docs/design.md): zinc-800 shapes stand in for a list's rows while it loads, instead of
 * words or a spinner. Each row is a circle and two lines, in a card; a list of names alone, such
 * as Events, gets one line a row. Screen readers hear what is loading.
 */
export function LoadingRows({ label, rows = 3, namesOnly = false, className }: {
  /** What is loading, for screen readers: "Loading the Event". */
  label: string;
  rows?: number;
  /** The list's rows are names alone: one line a row, with no circle. */
  namesOnly?: boolean;
  /** The screen's spacing only (margins), never colours or sizes. */
  className?: string;
}) {
  return (
    <div role="status" className={["card p-0 motion-safe:animate-pulse", className].filter(Boolean).join(" ")}>
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} data-row aria-hidden="true" className={`flex items-center gap-3 px-4 py-3 ${i > 0 ? "shadow-[inset_0_1px_0_var(--color-hairline)]" : ""}`}>
          {!namesOnly && <span className="size-8.5 shrink-0 rounded-full bg-raised" />}
          <span className="flex flex-1 flex-col gap-1.5">
            <span className={`h-3 rounded-full bg-raised ${WIDTHS[i % WIDTHS.length]}`} />
            {!namesOnly && <span className={`h-2.5 rounded-full bg-raised ${DETAIL_WIDTHS[i % DETAIL_WIDTHS.length]}`} />}
          </span>
        </div>
      ))}
    </div>
  );
}

/**
 * One zinc-800 shape for something that isn't a list, such as a chart or a QR code, while it
 * loads. Screen readers hear what is loading.
 */
export function LoadingShape({ label, className }: {
  /** What is loading, for screen readers: "Loading your Ratings". */
  label: string;
  /** Its size and corners, the same as what it stands in for, and the screen's spacing. */
  className: string;
}) {
  return (
    <div role="status" className={`bg-raised motion-safe:animate-pulse ${className}`}>
      <span className="sr-only">{label}</span>
    </div>
  );
}
