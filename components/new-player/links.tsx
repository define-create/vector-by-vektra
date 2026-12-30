import Link from "next/link";
import { ButtonLink } from "@/components/Button";

/**
 * The one button to Enter, wherever there are no Matches to show yet (#95, #104): the full width,
 * or its own width in an empty screen's card (#120).
 */
export function RecordMatchButton({ children = "Record a Match", full = true }: { children?: string; full?: boolean }) {
  return (
    <ButtonLink kind="main" full={full} href="/enter">
      {children}
    </ButtonLink>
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
