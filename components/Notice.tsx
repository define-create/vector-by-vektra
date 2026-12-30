import type { ReactNode } from "react";
import { CloseButton } from "@/components/Button";
import { AlertCircleIcon, AlertTriangleIcon, CircleCheckIcon, InfoCircleIcon } from "@/components/VectorIcons";

export type NoticeKind = "info" | "done" | "warning" | "error";

/**
 * Each kind's look and icon. Information is a card; the others are tinted at 12%. Each has its own
 * icon, named for screen readers, so a notice never relies on colour alone.
 */
const KINDS: Record<NoticeKind, { box: string; icon: string; Icon: typeof InfoCircleIcon; name: string }> = {
  info: { box: "card", icon: "text-sub", Icon: InfoCircleIcon, name: "Information" },
  done: { box: "rounded-card p-4 bg-emerald-500/12", icon: "text-emerald-400", Icon: CircleCheckIcon, name: "Done" },
  warning: { box: "rounded-card p-4 bg-amber-500/12", icon: "text-amber-400", Icon: AlertTriangleIcon, name: "Warning" },
  error: { box: "rounded-card p-4 bg-rose-500/12", icon: "text-rose-400", Icon: AlertCircleIcon, name: "Error" },
};

/** Up to two actions in a row: a Small button, then a quiet action. Or, with nothing to do, a close button. */
type Ending =
  | { actions?: readonly [ReactNode] | readonly [ReactNode, ReactNode]; onClose?: never }
  | { onClose: () => void; actions?: never };

/**
 * A notice (docs/design.md): an icon, a title (15px semibold) and words (14px, zinc-300), with
 * 16px corners. An error is announced at once; the others politely. There is no "OK" button: a
 * notice with nothing to do has a round 32px close button at its top right.
 */
export function Notice({ kind, title, children, actions, onClose, className }: Ending & {
  kind: NoticeKind;
  title: ReactNode;
  /** The words below the title. */
  children?: ReactNode;
  /** The screen's spacing only (margins), never colours or sizes. */
  className?: string;
}) {
  const { box, icon, Icon, name } = KINDS[kind];
  return (
    <div role={kind === "error" ? "alert" : "status"} className={["relative flex gap-3", box, className].filter(Boolean).join(" ")}>
      <Icon label={name} className={`mt-px shrink-0 ${icon}`} />
      <div className={`min-w-0 flex-1 ${onClose ? "pr-8" : ""}`}>
        <p className="text-[15px] leading-5 font-semibold text-ink">{title}</p>
        {children && <div className="mt-0.5 text-small text-sub">{children}</div>}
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
