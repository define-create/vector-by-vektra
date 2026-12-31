import Link from "next/link";
import { ButtonLink } from "@/components/Button";
import { PlusIcon } from "@/components/VectorIcons";

/**
 * The one button to Enter, wherever there are no Matches to show yet (#95, #104): the full width,
 * or its own width in an empty screen's card (#120). On a New Player's Home it starts with the
 * plus icon, as the tab bar's Match does (#142).
 */
export function RecordMatchButton({ children = "Record a Match", full = true, plus = false }: {
  children?: string;
  full?: boolean;
  plus?: boolean;
}) {
  return (
    <ButtonLink kind="main" full={full} href="/enter">
      {plus && <PlusIcon line={2.25} className="shrink-0" />}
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
