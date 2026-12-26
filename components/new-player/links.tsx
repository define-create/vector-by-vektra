import Link from "next/link";

/** The one button to Enter, wherever there are no Matches to show yet (#95, #104). */
export function RecordMatchButton({ children = "Record a Match" }: { children?: string }) {
  return (
    <Link
      href="/enter"
      className="w-full rounded-lg bg-zinc-100 px-4 py-3 text-center text-base font-medium text-zinc-900"
    >
      {children}
    </Link>
  );
}

/** For an Account with no Player: claim the Player you already are (#70, #104). */
export function GetYourHistoryLink() {
  return (
    <Link href="/setup" className="text-center text-sm text-zinc-500 hover:text-zinc-300">
      Already played here? Get your history
    </Link>
  );
}
