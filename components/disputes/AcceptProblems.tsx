import { Notice } from "@/components/Notice";
import { DUPLICATE_ADVICE, type AcceptDispute } from "@/components/disputes/useAcceptDispute";

/**
 * Why a Recorder's Accept didn't go through, under what they accepted from (#49, #136): an Error
 * notice, or a Warning that the result seems recorded already. Both have a close button.
 */
export function AcceptProblems({
  error,
  duplicate,
  dismissError,
  dismissDuplicate,
  className,
}: Pick<AcceptDispute, "error" | "duplicate" | "dismissError" | "dismissDuplicate"> & {
  /** The screen's spacing only (margins). */
  className?: string;
}) {
  return (
    <>
      {error && (
        <Notice kind="error" title="Couldn't accept the Dispute" onClose={dismissError} className={className}>
          {error}
        </Notice>
      )}
      {duplicate && (
        <Notice kind="warning" title="Recorded already?" announce onClose={dismissDuplicate} className={className}>
          {duplicate} {DUPLICATE_ADVICE}
        </Notice>
      )}
    </>
  );
}
