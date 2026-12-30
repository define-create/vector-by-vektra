/**
 * A Match's result as a round 26px W or L (docs/design.md): emerald or rose at 14%, with 13px bold
 * emerald-400 or rose-400 letters. Screen readers hear "Win" or "Loss".
 */
export function WinLossMark({ won }: { won: boolean }) {
  return (
    <span
      role="img"
      aria-label={won ? "Win" : "Loss"}
      className={`flex size-6.5 shrink-0 items-center justify-center rounded-full text-caption font-bold ${
        won ? "bg-action/14 text-win" : "bg-loss/14 text-loss"
      }`}
    >
      {won ? "W" : "L"}
    </span>
  );
}
