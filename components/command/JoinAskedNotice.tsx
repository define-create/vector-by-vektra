"use client";

import { useState } from "react";
import { Notice } from "@/components/Notice";

/**
 * Home's done notice after joining a Club and asking its Admins to add the
 * Matches recorded under another Nickname (#134). It stays until it's closed
 * or they leave Home.
 */
export function JoinAskedNotice({ clubName, name }: { clubName: string; name: string }) {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  return (
    <div className="px-5 pt-4">
      <Notice kind="done" title={`You're in ${clubName}`} onClose={() => setOpen(false)}>
        We asked its Admins about {name}. If one approves, {name}&apos;s Matches join yours.
      </Notice>
    </div>
  );
}
