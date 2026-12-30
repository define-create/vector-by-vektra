import type { ReactNode } from "react";
import type { TrophyIcon } from "@/components/VectorIcons";

/**
 * An empty screen (docs/design.md): a card with a round 52px icon, a Headline saying what will
 * appear here, a line of words (14px, zinc-400), and the one action that makes it appear, where
 * there is one. For a whole screen, tab or section with nothing yet; a list inside a card says
 * what will appear in one line instead.
 */
export function EmptyScreen({ icon: Icon, title, children, action, className }: {
  /** A Vector icon, drawn 26px in the round. */
  icon: typeof TrophyIcon;
  /** What will appear here. */
  title: ReactNode;
  /** The line of words below it. */
  children: ReactNode;
  /** The one action that makes it appear, such as a main button. */
  action?: ReactNode;
  /** The screen's spacing only (margins), never colours or sizes. */
  className?: string;
}) {
  return (
    <div className={["card flex flex-col items-center gap-2.5 px-5 py-7 text-center", className].filter(Boolean).join(" ")}>
      <span className="flex size-13 items-center justify-center rounded-full bg-raised text-sub">
        <Icon size={26} />
      </span>
      <h2 className="mt-1 text-headline text-ink">{title}</h2>
      <p className="max-w-65 text-small text-meta">{children}</p>
      {action && <div className="mt-1.5">{action}</div>}
    </div>
  );
}
