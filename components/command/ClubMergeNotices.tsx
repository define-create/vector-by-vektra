"use client";

import { useEffect, useState } from "react";

/**
 * "<B> is now part of <A>" (#86), on Home for someone who was in a Club that
 * was merged into another. Shown once: it's noted as seen as soon as it's on
 * screen, and stays until it's put away or they leave Home.
 */
export function ClubMergeNotices({ notices }: { notices: { fromName: string; intoName: string }[] }) {
  const [open, setOpen] = useState(true);

  useEffect(() => {
    fetch("/api/account/club-merge-notices", { method: "POST" }).catch(() => {});
  }, []);

  if (!open || notices.length === 0) return null;
  return (
    <div className="px-5 pt-4">
      <div role="status" className="flex flex-col gap-2 rounded-xl border border-zinc-800 bg-zinc-900 p-4">
        {notices.map((n) => (
          <p key={`${n.fromName}>${n.intoName}`} className="text-zinc-100">
            {n.fromName} is now part of {n.intoName}. Its Matches, Members and Events are all here.
          </p>
        ))}
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="self-start rounded-lg border border-zinc-700 px-3 py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-800"
        >
          OK
        </button>
      </div>
    </div>
  );
}
