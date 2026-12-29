"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { GuestEmailSheet } from "@/components/auth/GuestEmailSheet";
import { Button } from "@/components/Button";

/**
 * Asks a Guest who is a Club's Admin to add their email, so the Club doesn't
 * depend on one phone (#84). "Add your email" opens the code flow; "Not now"
 * puts it away. Either way it never blocks anything. onAnswer is called when
 * either is tapped; onDone once it's put away or the code flow is closed.
 */
export function AdminEmailAsk({
  clubName,
  onAnswer,
  onDone,
  className = "",
}: {
  clubName: string;
  onAnswer?: () => void;
  onDone: () => void;
  className?: string;
}) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);

  if (adding) {
    return <GuestEmailSheet onClose={onDone} onAdded={() => router.refresh()} />;
  }

  return (
    <div className={`flex flex-col gap-2 rounded-lg border border-zinc-700 p-3 ${className}`}>
      <p className="text-sm text-zinc-300">
        Add your email so {clubName} doesn&apos;t depend on this phone. If you lose it, you keep your Account and the
        Club.
      </p>
      <div className="flex gap-2">
        <Button
          kind="secondary"
          small
          onClick={() => {
            onAnswer?.();
            setAdding(true);
          }}
        >
          Add your email
        </Button>
        <Button
          kind="secondary"
          small
          onClick={() => {
            onAnswer?.();
            onDone();
          }}
        >
          Not now
        </Button>
      </div>
    </div>
  );
}
