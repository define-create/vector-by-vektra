"use client";

import { useRouter } from "next/navigation";
import { Notice } from "@/components/Notice";
import { AcceptNotice } from "@/components/disputes/AcceptNotice";

/** Accept on the notice, for the Recorder who can still accept it. `query`: what the corrected Match's page opens with. */
export interface AcceptOffer {
  disputeId: string;
  /** "Accept 7–11". */
  label: string;
  query: string;
}

/**
 * On a disputed Match's page (#136): a Warning notice (#120) with who disputes the score, the score
 * they say is right, their note, and who settles it. For the Recorder, on the day they recorded
 * it, it ends with Accept and that score, which opens the corrected Match.
 */
export function DisputeNotice({
  title,
  said,
  note,
  settles,
  accept,
}: {
  title: string;
  /** "They say Riley & Jo 7–11 Lee & Kit, not 11–7." */
  said: string;
  note: string | null;
  /** Who settles it, and that the Match counts until then. */
  settles: string;
  accept?: AcceptOffer;
}) {
  const words = (
    <>
      <p>{said}</p>
      {note && <p className="mt-1 break-words whitespace-pre-wrap">“{note}”</p>}
      <p className="mt-1">{settles}</p>
    </>
  );
  return (
    <section aria-label="Disputed" className="flex flex-col gap-3">
      {accept ? (
        <AcceptableNotice title={title} accept={accept}>
          {words}
        </AcceptableNotice>
      ) : (
        <Notice kind="warning" title={title} stays>
          {words}
        </Notice>
      )}
    </section>
  );
}

function AcceptableNotice({
  title,
  accept: { disputeId, label, query },
  children,
}: {
  title: string;
  accept: AcceptOffer;
  children: React.ReactNode;
}) {
  const router = useRouter();
  return (
    <AcceptNotice
      title={title}
      disputeId={disputeId}
      label={label}
      // Accepting Voids this Match for a corrected one, so the page moves to it.
      onSettled={({ correctionId }) => (correctionId ? router.replace(`/match/${correctionId}${query}`) : router.refresh())}
    >
      {children}
    </AcceptNotice>
  );
}
