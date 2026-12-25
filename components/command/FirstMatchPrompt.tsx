import Link from "next/link";

/**
 * The obvious next step on a new Player's Home (#71): record a Match. An
 * Account with no Player that has played here learns how to get its history:
 * with an Invite (#70).
 */
export function FirstMatchPrompt({ matchCount, hasPlayer }: { matchCount: number; hasPlayer: boolean }) {
  return (
    <div className="px-5 pt-4 flex flex-col gap-2">
      <Link
        href="/enter"
        className="w-full rounded-lg bg-zinc-100 px-4 py-3 text-center text-base font-medium text-zinc-900"
      >
        {matchCount === 0 ? "Record your first Match" : "Record a Match"}
      </Link>
      {!hasPlayer && (
        <Link href="/setup" className="text-center text-sm text-zinc-500 hover:text-zinc-300">
          Already played here? Get your history
        </Link>
      )}
    </div>
  );
}
