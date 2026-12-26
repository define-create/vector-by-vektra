"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import AddEmailSheet from "@/components/enter/match/AddEmailSheet";

/**
 * "Add your email" on a Guest's Profile (#103): the same code flow as the
 * Saved screen's, so they keep their Account if they lose their phone.
 */
export function AddEmailButton() {
  const router = useRouter();
  const [adding, setAdding] = useState(false);

  return (
    <>
      <p className="text-sm text-zinc-400">Add your email to keep your Account if you lose your phone.</p>
      <button
        type="button"
        onClick={() => setAdding(true)}
        // The same button as the Guest Admin's email ask (components/auth/AdminEmailAsk.tsx).
        className="self-start mt-1 rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-200 hover:border-zinc-500"
      >
        Add your email
      </button>
      {adding && (
        // The sheet's colours come from the Enter Match palette.
        <div className="enter-screen" data-scheme="dark">
          <AddEmailSheet onClose={() => setAdding(false)} onAdded={() => router.refresh()} />
        </div>
      )}
    </>
  );
}
