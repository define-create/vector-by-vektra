"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import AddEmailSheet from "@/components/enter/match/AddEmailSheet";

const button =
  "rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-200 hover:border-zinc-500";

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
    return (
      // The sheet's colours come from the Enter Match palette.
      <div className="enter-screen" data-scheme="dark">
        <AddEmailSheet onClose={onDone} onAdded={() => router.refresh()} />
      </div>
    );
  }

  return (
    <div className={`flex flex-col gap-2 rounded-lg border border-zinc-700 p-3 ${className}`}>
      <p className="text-sm text-zinc-300">
        Add your email so {clubName} doesn&apos;t depend on this phone. If you lose it, you keep your Account and the
        Club.
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => {
            onAnswer?.();
            setAdding(true);
          }}
          className={button}
        >
          Add your email
        </button>
        <button
          type="button"
          onClick={() => {
            onAnswer?.();
            onDone();
          }}
          className={`${button} text-zinc-400`}
        >
          Not now
        </button>
      </div>
    </div>
  );
}
