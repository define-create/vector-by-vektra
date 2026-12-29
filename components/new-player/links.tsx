import Link from "next/link";
import { ButtonLink } from "@/components/Button";

/** The one button to Enter, wherever there are no Matches to show yet (#95, #104). */
export function RecordMatchButton({ children = "Record a Match" }: { children?: string }) {
  return (
    <ButtonLink kind="main" full href="/enter">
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
