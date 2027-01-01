"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { AdminEmailAsk } from "@/components/auth/AdminEmailAsk";
import { noteAdminEmailAsked, wasAdminEmailAsked } from "@/lib/enter/device-prefs";

const noChanges = () => () => {};

/**
 * Home asks a Guest Admin to add their email the first time they open it on
 * a later Club Day than the one their Club was made on (#84; the server
 * decides when). This phone asks once per Club.
 */
export function GuestAdminEmailPrompt({ clubId, clubName }: { clubId: string; clubName: string }) {
  // Read once a visit for each Club: the note below mustn't hide the ask when
  // Home is drawn again, as after Accept or dev's double first draw (#157).
  const [askedOnArrival] = useState(() => new Map<string, boolean>());
  const readAsked = useCallback(() => {
    if (!askedOnArrival.has(clubId)) askedOnArrival.set(clubId, wasAdminEmailAsked("home", clubId));
    return askedOnArrival.get(clubId)!;
  }, [askedOnArrival, clubId]);
  // Storage isn't there on the server, so nothing is shown until it's read.
  const asked = useSyncExternalStore(noChanges, readAsked, () => true);
  /** Once tapped it stays up, so the code flow it opened isn't taken away, until it's done. */
  const [step, setStep] = useState<"asking" | "answering" | "done">("asking");

  // Shown once: noted as soon as it's on screen.
  useEffect(() => {
    if (!asked) noteAdminEmailAsked("home", clubId);
  }, [asked, clubId]);

  if (step === "done" || (step === "asking" && asked)) return null;
  return (
    <div className="px-5 pt-4">
      <AdminEmailAsk
        clubName={clubName}
        onAnswer={() => setStep("answering")}
        onDone={() => setStep("done")}
      />
    </div>
  );
}
