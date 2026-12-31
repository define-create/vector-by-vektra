"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Notice } from "@/components/Notice";
import { ButtonLink } from "@/components/Button";
import { AcceptNotice } from "@/components/disputes/AcceptNotice";
import type { DisputeNoticeData } from "@/lib/services/dispute-notices";

/**
 * Disputes at the top of Home (#141): a Warning notice for each one its Recorder can still accept,
 * with Accept and "See the Match", and a Done notice for each settled one not seen yet. Those are
 * noted as seen as soon as they're on screen, and stay until closed or Home is left. Accepting
 * one stays on Home, says so in a Done notice, and refreshes Home.
 */
export function DisputeNotices({ toAccept, settled, asOf }: DisputeNoticeData) {
  const router = useRouter();
  const [accepted, setAccepted] = useState<string | null>(null);
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  // Each one shown stays until it's closed or Home is left, though a refresh no longer brings it.
  const [shown, setShown] = useState(settled);
  const arrived = settled.filter((d) => !shown.some((s) => s.disputeId === d.disputeId));
  if (arrived.length > 0) setShown([...shown, ...arrived]);
  const anySettled = settled.length > 0;

  useEffect(() => {
    if (!anySettled) return;
    fetch("/api/disputes/mine", { method: "POST", body: JSON.stringify({ action: "seen", asOf }) }).catch(() => {});
  }, [anySettled, asOf]);

  const unclosed = shown.filter((d) => !closed.has(d.disputeId));
  if (!accepted && toAccept.length === 0 && unclosed.length === 0) return null;
  return (
    <div className="flex flex-col gap-3 px-5 pt-4">
      {accepted && (
        <Notice kind="done" title="Dispute settled" onClose={() => setAccepted(null)}>
          {accepted}
        </Notice>
      )}
      {toAccept.map((d) => (
        <AcceptNotice
          key={d.disputeId}
          title={d.title}
          disputeId={d.disputeId}
          label={d.accept}
          secondAction={
            <ButtonLink key="see" kind="quiet" small muted href={`/match/${d.matchId}?from=home`}>
              See the Match
            </ButtonLink>
          }
          onSettled={({ message }) => {
            setAccepted(message);
            router.refresh();
          }}
        >
          {d.words}
        </AcceptNotice>
      ))}
      {unclosed.map((d) => (
        <Notice key={d.disputeId} kind="done" title={d.title} onClose={() => setClosed((s) => new Set(s).add(d.disputeId))}>
          {d.words}
        </Notice>
      ))}
    </div>
  );
}
