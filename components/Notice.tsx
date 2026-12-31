import type { ReactNode } from "react";
import { CloseButton } from "@/components/Button";
import { AlertTriangleIcon, CheckIcon, InfoCircleIcon, type VectorIcon } from "@/components/VectorIcons";

export type NoticeKind = "info" | "done" | "warning" | "error";

/** What went wrong, and why: an Error notice's title and words. */
export type Problem = { title: string; why: string };

/**
 * Each kind's look and icon, as the style board draws them. Information is a card; the others are
 * tinted at 12%. The icon is named for screen readers, and the title says what happened, so a
 * notice never relies on colour alone.
 */
const KINDS: Record<NoticeKind, { box: string; icon: string; Icon: VectorIcon; name: string }> = {
  info: { box: "card", icon: "text-sub", Icon: InfoCircleIcon, name: "Information" },
  done: { box: "rounded-card p-4 bg-emerald-500/12", icon: "text-emerald-400", Icon: CheckIcon, name: "Done" },
  warning: { box: "rounded-card p-4 bg-amber-500/12", icon: "text-amber-400", Icon: AlertTriangleIcon, name: "Warning" },
  error: { box: "rounded-card p-4 bg-rose-500/12", icon: "text-rose-400", Icon: AlertTriangleIcon, name: "Error" },
};

/**
 * How a notice ends: up to two actions in a row (a Small button, then a quiet action), or, with
 * nothing to do, a close button. A notice that is the screen's own message stays, with neither:
 * a Match under Dispute, a link that no longer works, the words a sheet ends on once it's sent.
 * It goes when its screen or its state does.
 */
type Ending =
  | { actions: readonly [ReactNode] | readonly [ReactNode, ReactNode]; onClose?: never; stays?: never }
  | { onClose: () => void; actions?: never; stays?: never }
  | { stays: true; actions?: never; onClose?: never };

/**
 * A notice (docs/design.md): an icon, a title (15px semibold) and words (14px, zinc-300), with
 * 16px corners. A notice whose words say it all, such as a closed Club's, has no title. There is
 * no "OK" button. Screen readers announce an error at once and a Done notice politely; any other
 * notice that comes in reply to something the Player did says so with `announce`.
 */
export function Notice({ kind, title, children, actions, onClose, announce, className }: Ending & {
  kind: NoticeKind;
  /** What happened. Left out where the words say it all. */
  title?: ReactNode;
  /** The words below the title. */
  children?: ReactNode;
  /** It appears in reply to something the Player did, so screen readers announce it. */
  announce?: boolean;
  /** The screen's spacing only (margins), never colours or sizes. */
  className?: string;
}) {
  const { box, icon, Icon, name } = KINDS[kind];
  const role = kind === "error" ? "alert" : (announce ?? kind === "done") ? "status" : undefined;
  return (
    <div role={role} className={["relative flex gap-3", box, className].filter(Boolean).join(" ")}>
      <Icon label={name} className={`mt-px shrink-0 ${icon}`} />
      <div className={`min-w-0 flex-1 ${onClose ? "pr-8" : ""}`}>
        {title && <p className="text-[15px] leading-5 font-semibold text-ink">{title}</p>}
        {children && <div className={`text-small text-sub ${title ? "mt-0.5" : ""}`}>{children}</div>}
        {actions && <div className="mt-3 flex flex-wrap items-center gap-4">{actions}</div>}
      </div>
      {onClose && (
        <div className="absolute top-2 right-2">
          <CloseButton onClick={onClose} />
        </div>
      )}
    </div>
  );
}
