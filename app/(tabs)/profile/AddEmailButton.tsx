"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { GuestEmailSheet } from "@/components/auth/GuestEmailSheet";
import { Button } from "@/components/Button";

/**
 * "Add your email" on a Guest's Profile (#103): the same code flow as the
 * Saved screen's, so they keep their Account if they lose their phone.
 */
export function AddEmailButton() {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);

  return (
    <>
      <p className="text-sm text-zinc-400">Add your email to keep your Account if you lose your phone.</p>
      <Button kind="secondary" small onClick={() => setAdding(true)} className="self-start mt-1">
        Add your email
      </Button>
      {adding && (
        <GuestEmailSheet
          onAdded={() => setAdded(true)}
          onClose={() => {
            setAdding(false);
            // Only now: refreshing shows Profile with the email, and without this button.
            if (added) router.refresh();
          }}
        />
      )}
    </>
  );
}
