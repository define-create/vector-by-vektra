import Link from "next/link";
import { ChevronRightIcon } from "@/components/VectorIcons";
import { Wordmark } from "@/components/Wordmark";

/**
 * The signed-out top bar (docs/design.md › Signed-out pages): on Start, Sign in, Welcome, Join and
 * Invite. It is 56px tall with the wordmark (13px) centred, and Back on the left only where there's
 * a step to go back to. There is no gear, Club or Profile.
 */
export function SignedOutTopBar({ back }: {
  /** Where Back goes: a page, or a step back on this page. Without it, there's no Back. */
  back?: string | (() => void);
}) {
  return (
    <div className="relative flex h-14 shrink-0 items-center px-2">
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <Wordmark size={13} />
      </div>
      {back !== undefined && <BackButton back={back} />}
    </div>
  );
}

const BACK = "relative flex size-11 items-center justify-center text-sub hover:text-ink";

/** Back: a 24px zinc-300 chevron, 44px to tap, named "Back" for screen readers. */
function BackButton({ back }: { back: string | (() => void) }) {
  const chevron = <ChevronRightIcon size={24} className="rotate-180" />;
  if (typeof back === "string") {
    return (
      <Link href={back} aria-label="Back" className={BACK}>
        {chevron}
      </Link>
    );
  }
  return (
    <button type="button" onClick={back} aria-label="Back" className={BACK}>
      {chevron}
    </button>
  );
}
