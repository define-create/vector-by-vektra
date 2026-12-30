"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { GuestEmailSheet } from "@/components/auth/GuestEmailSheet";
import { Button } from "@/components/Button";
import { Notice } from "@/components/Notice";

/**
 * Asks a Guest who is a Club's Admin to add their email, so the Club doesn't
 * depend on one phone (#84). "Add your email" opens the code flow; "Not now"
 * puts it away. Either way it never blocks anything. onAnswer is called when
 * either is tapped; onDone once it's put away or the code flow is closed. An
 * Information notice (#120).
 */
export function AdminEmailAsk({
  clubName,
  onAnswer,
  onDone,
  className,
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
    <Notice
      kind="info"
      title="Keep the Club if you lose this phone"
      className={className}
      actions={[
        <Button
          key="add"
          kind="secondary"
          small
          onClick={() => {
            onAnswer?.();
            setAdding(true);
          }}
        >
          Add your email
        </Button>,
        <Button
          key="later"
          kind="quiet"
          small
          onClick={() => {
            onAnswer?.();
            onDone();
          }}
        >
          Not now
        </Button>,
      ]}
    >
      Add your email so {clubName} doesn&apos;t depend on this phone. If you lose it, you keep your Account and the
      Club.
    </Notice>
  );
}
