/**
 * A Match's result as a round 26px W or L (docs/design.md): emerald or rose at 14%, with bold
 * emerald-400 or rose-400 letters. Screen readers hear "Win" or "Loss".
 */
export function WinLossMark({ won }: { won: boolean }) {
  return (
    <span
      role="img"
      aria-label={won ? "Win" : "Loss"}
      className={`flex size-6.5 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
        won ? "bg-emerald-500/14 text-emerald-400" : "bg-rose-400/14 text-rose-400"
      }`}
    >
      {won ? "W" : "L"}
    </span>
  );
}
