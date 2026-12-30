/** What shows when a Key Driver hasn't moved, or its change isn't known yet. */
const NO_CHANGE = "─";

interface Props {
  label: string;
  value: string;
  /** The value's colour; the words' own colour unless it says something, as Form does. */
  valueColor?: string;
  delta: number | null;
  deltaUnit?: string;
}

/** A change as "↑ 4.0%" or "↓ 0.1" in the win or loss colour, or a quiet dash when there's none. */
function changeShown(delta: number | null, unit: string): { text: string; color: string } {
  if (delta === null || delta === 0) return { text: NO_CHANGE, color: "text-meta" };
  const size = `${Math.abs(delta).toFixed(1)}${unit}`;
  return delta > 0 ? { text: `↑ ${size}`, color: "text-win" } : { text: `↓ ${size}`, color: "text-loss" };
}

/**
 * One Key Driver, a column of the Key Drivers card (#139): its name in Caption, its value in the
 * Number style, and its change below.
 */
export function DriverTile({ label, value, valueColor = "text-ink", delta, deltaUnit = "" }: Props) {
  const shown = changeShown(delta, deltaUnit);
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-0.5 px-3 py-3.5">
      <span className="text-caption text-meta">{label}</span>
      <p className={`text-number ${valueColor}`}>{value}</p>
      {shown.text === NO_CHANGE ? (
        <span className={`text-caption font-medium ${shown.color}`}>
          <span aria-hidden="true">{NO_CHANGE}</span>
          <span className="sr-only">No change</span>
        </span>
      ) : (
        <span className={`text-caption font-medium ${shown.color}`}>{shown.text}</span>
      )}
    </div>
  );
}
