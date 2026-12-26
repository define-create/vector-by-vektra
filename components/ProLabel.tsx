/**
 * The label on every feature planned for Pro (#88): the same words and look
 * everywhere, so nobody is surprised later. Nothing is blocked.
 */
export const PRO_LABEL = "Pro, free during early access";

export default function ProLabel() {
  return (
    <span className="inline-block rounded-full bg-zinc-700 px-2 py-0.5 text-xs font-medium text-zinc-400">
      {PRO_LABEL}
    </span>
  );
}
