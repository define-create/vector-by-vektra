"use client";

import { useState, useSyncExternalStore } from "react";
import { AdminEmailAsk } from "@/components/auth/AdminEmailAsk";
import { noteAdminEmailAsked, wasAdminEmailAsked } from "@/lib/enter/device-prefs";

const noChanges = () => () => {};

/**
 * Home asks a Guest Admin to add their email, from a later Club Day than the
 * one their Club was made on (#84; the server decides when). Once answered,
 * with "Add your email" or "Not now", this phone doesn't ask again for that
 * Club.
 */
export function GuestAdminEmailPrompt({ clubId, clubName }: { clubId: string; clubName: string }) {
  // Storage isn't there on the server, so nothing is shown until it's read.
  const answered = useSyncExternalStore(noChanges, () => wasAdminEmailAsked(clubId), () => true);
  /** Once answered here it stays up, so the code flow it opened isn't taken away, until it's done. */
  const [step, setStep] = useState<"asking" | "answering" | "done">("asking");

  if (step === "done" || (step === "asking" && answered)) return null;
  return (
    <div className="px-5 pt-4">
      <AdminEmailAsk
        clubName={clubName}
        onAnswer={() => {
          noteAdminEmailAsked(clubId);
          setStep("answering");
        }}
        onDone={() => setStep("done")}
        className="bg-zinc-900"
      />
    </div>
  );
}
