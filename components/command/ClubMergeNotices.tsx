"use client";

import { useEffect, useState } from "react";
import { Notice } from "@/components/Notice";

/** A Club that was merged into another, for someone who was in it. */
export type MergeNotice = { fromName: string; intoName: string };

const keyOf = (n: MergeNotice) => `${n.fromName}>${n.intoName}`;

/**
 * "<B> is now part of <A>" (#86), on Home for someone who was in a Club that
 * was merged into another. Shown once: it's noted as seen as soon as it's on
 * screen, and stays until it's closed or they leave Home. Each merge is its
 * own notice (#120).
 */
export function ClubMergeNotices({ notices }: { notices: MergeNotice[] }) {
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    fetch("/api/account/club-merge-notices", { method: "POST" }).catch(() => {});
  }, []);

  const open = notices.filter((n) => !closed.has(keyOf(n)));
  if (open.length === 0) return null;
  return (
    <div className="flex flex-col gap-3 px-5 pt-4">
      {open.map((n) => (
        <Notice key={keyOf(n)} kind="info" title={`${n.fromName} is now part of ${n.intoName}`} onClose={() => setClosed((s) => new Set(s).add(keyOf(n)))}>
          Its Matches, Members and Events are all here.
        </Notice>
      ))}
    </div>
  );
}
