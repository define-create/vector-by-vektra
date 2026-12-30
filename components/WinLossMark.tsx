/**
 * A Match's result as a round W or L (docs/design.md): emerald or rose at 14%, with bold emerald-400
 * or rose-400 letters. Small (26px, 13px letters) in a list, as on Invite; big (34px, 14px letters)
 * on a Match's scoreboard. Screen readers hear "Win" or "Loss".
 */
export function WinLossMark({ won, big = false }: { won: boolean; big?: boolean }) {
  return (
    <span
      role="img"
      aria-label={won ? "Win" : "Loss"}
      className={`flex shrink-0 items-center justify-center rounded-full font-bold ${big ? "size-8.5 text-small" : "size-6.5 text-caption"} ${
        won ? "bg-action/14 text-win" : "bg-loss/14 text-loss"
      }`}
    >
      {won ? "W" : "L"}
    </span>
  );
}
