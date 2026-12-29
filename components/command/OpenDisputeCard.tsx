import { clubMomentLabel } from "@/lib/time/club-day";

/** On a disputed Match: who disputes it, the result they say is right, and their note. */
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
    <section aria-label="Disputed" className="rounded-card border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5">
      <p className="text-sm font-medium text-amber-100">Disputed</p>
      <p className="mt-1 text-sm text-zinc-200">
        {raisedBy} says the right result is: <b className="font-semibold">{proposed}</b>
      </p>
      {note && <p className="mt-1 text-sm break-words whitespace-pre-wrap text-zinc-200">“{note}”</p>}
      <p className="mt-1 text-xs text-amber-200/70">
        Raised {clubMomentLabel(raisedAt, now)}. The Match keeps counting until the Dispute is settled.
      </p>
    </section>
  );
}
