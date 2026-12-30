"use client";

import { useState, useTransition } from "react";
import { sendSettlement, type SettleReply } from "@/components/disputes/settle";

/** What a Recorder is told when the result they'd accept seems to be recorded already. */
export const DUPLICATE_ADVICE = "If they played twice, accept it anyway. If it was recorded twice, leave this one to an Admin.";

export interface AcceptDispute {
  accept: () => Promise<void>;
  busy: boolean;
  /** Why it wasn't accepted. */
  error: string | null;
  /** The Match that seems to have this result already. */
  duplicate: string | null;
  dismissError: () => void;
  dismissDuplicate: () => void;
}

/**
 * A Recorder accepting a Dispute on their Match (#49): from the Disputes card and the Match's page.
 * When the result seems recorded already, the next accept keeps it anyway. `onSettled` runs in a
 * transition, so the button stays busy while what it does (a refresh, a new page) arrives.
 */
export function useAcceptDispute(
  disputeId: string,
  onSettled: (settled: Extract<SettleReply, { kind: "settled" }>) => void,
): AcceptDispute {
  const [sending, setSending] = useState(false);
  const [settling, startSettling] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<string | null>(null);

  async function accept() {
    setSending(true);
    setError(null);
    setDuplicate(null);
    const reply = await sendSettlement(`/api/disputes/${disputeId}/accept`, { action: "accept", keep: duplicate !== null });
    if (reply.kind === "settled") startSettling(() => onSettled(reply));
    else if (reply.kind === "duplicate") setDuplicate(reply.text);
    else setError(reply.message);
    setSending(false);
  }

  return {
    accept,
    busy: sending || settling,
    error,
    duplicate,
    dismissError: () => setError(null),
    dismissDuplicate: () => setDuplicate(null),
  };
}
