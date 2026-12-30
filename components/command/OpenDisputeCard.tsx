import { clubMomentLabel } from "@/lib/time/club-day";
import { Notice } from "@/components/Notice";

/** On a disputed Match: who disputes it, the result they say is right, and their note. A Warning notice (#120). */
export default function OpenDisputeCard({
  raisedBy,
  raisedAt,
  proposed,
  note,
  now = new Date(),
}: {
  raisedBy: string;
  raisedAt: Date;
  proposed: string;
  note: string | null;
  now?: Date;
}) {
  return (
    <section aria-label="Disputed">
      <Notice kind="warning" title="Disputed" stays>
        <p>
          {raisedBy} says the right result is: <b className="font-semibold text-ink">{proposed}</b>
        </p>
        {note && <p className="mt-1 break-words whitespace-pre-wrap">“{note}”</p>}
        <p className="mt-1 text-caption">
          Raised {clubMomentLabel(raisedAt, now)}. The Match keeps counting until the Dispute is settled.
        </p>
      </Notice>
    </section>
  );
}
