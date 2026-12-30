import Link from "next/link";
import { ChevronRightIcon } from "@/components/VectorIcons";
import { Wordmark } from "@/components/Wordmark";

/**
 * The top bar (docs/design.md), 56px tall, with Back on the left only where there's a step to go
 * back to, and no gear, Club or Profile. Signed-out pages (Start, Sign in, Welcome, Join and Invite)
 * have the wordmark (13px) centred; a page opened from a tab, such as a Match's page, has its title
 * centred in the Headline style instead.
 */
export function TopBar({ back, title }: {
  /** Where Back goes: a page, or a step back on this page. Without it, there's no Back. */
  back?: string | (() => void);
  /** A page opened from a tab: its title, in place of the wordmark. */
  title?: string;
}) {
  return (
    <div className="relative flex h-14 shrink-0 items-center px-2">
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-15">
        {title ? <h1 className="truncate text-headline text-ink">{title}</h1> : <Wordmark size={13} />}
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
