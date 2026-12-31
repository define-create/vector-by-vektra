import type { ReactNode } from "react";
import { Wordmark } from "@/components/Wordmark";

/** The Club's name in the header: 18px semibold zinc-50, cut short with "…" when long. */
export const CLUB_NAME_CLASS = "block max-w-full truncate text-headline text-ink";

/** Marks the header's 64px bar, so a menu opened from it can dim the screen below it. */
export const HEADER_BAR_ATTR = "data-header-bar";

/**
 * The header's frame (docs/design.md), for the app and the Demo: 64px tall, the wordmark on its
 * own row above the Club, both centred on the screen, with a 40px place on the left and one on
 * the right. The centre keeps 60px from each edge, so a long Club name is cut short there and
 * never pushes either side aside. With no Club yet, the centre holds the wordmark alone.
 */
export function HeaderBar({ left, club, right, below }: {
  /** The Admin gear, or nothing: the place stays, so the centre stays centred. */
  left?: ReactNode;
  /** The Club, under the wordmark. */
  club?: ReactNode;
  right?: ReactNode;
  /** What sits just under the header, such as the closed-Club line. */
  below?: ReactNode;
}) {
  return (
    <header className="pt-safe-top shrink-0 bg-background">
      <div {...{ [HEADER_BAR_ATTR]: "" }} className="relative mx-auto flex h-16 w-full max-w-xl items-center justify-between px-3">
        <div className="flex w-10 justify-center">{left}</div>
        <div className="absolute inset-x-15 inset-y-0 flex flex-col items-center justify-center gap-1.5">
          {club ? (
            <>
              <Wordmark size={12} muted />
              {club}
            </>
          ) : (
            <Wordmark size={13} />
          )}
        </div>
        <div className="flex min-w-10 justify-center">{right}</div>
      </div>
      {below}
    </header>
  );
}
