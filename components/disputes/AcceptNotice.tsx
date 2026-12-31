"use client";

import type { ReactNode } from "react";
import { Notice } from "@/components/Notice";
import { Button } from "@/components/Button";
import { useAcceptDispute } from "@/components/disputes/useAcceptDispute";
import { AcceptProblems } from "@/components/disputes/AcceptProblems";
import type { SettleReply } from "@/components/disputes/settle";

/**
 * A Dispute its Recorder can still accept, on Home (#141) and on the Match's page (#136): a Warning
 * notice (#120) ending with Accept and the score proposed, as a Small button, and any quiet action
 * after it. Why an Accept didn't go through shows under it.
 */
export function AcceptNotice({
  title,
  disputeId,
  label,
  secondAction,
  onSettled,
  children,
}: {
  title: string;
  disputeId: string;
  /** "Accept 7–11". */
  label: string;
  /** A quiet action after Accept. */
  secondAction?: ReactNode;
  onSettled: (settled: Extract<SettleReply, { kind: "settled" }>) => void;
  /** The notice's words. */
  children: ReactNode;
}) {
  const { accept, busy, duplicate, ...problems } = useAcceptDispute(disputeId, onSettled);
  const acceptButton = (
    <Button key="accept" kind="main" small disabled={busy} onClick={() => void accept()}>
      {busy ? "Accepting…" : duplicate ? "Accept anyway" : label}
    </Button>
  );
  return (
    <>
      <Notice kind="warning" title={title} actions={secondAction ? [acceptButton, secondAction] : [acceptButton]}>
        {children}
      </Notice>
      <AcceptProblems duplicate={duplicate} {...problems} />
    </>
  );
}
