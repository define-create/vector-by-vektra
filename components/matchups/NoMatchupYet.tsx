import { GetYourHistoryLink, RecordMatchButton } from "@/components/new-player/links";
import { MetricInfoSheet } from "@/components/command/MetricInfoSheet";
import { TERM_INFO } from "@/lib/explanations";

/**
 * Matchup for an Account with no Player yet (#104): the message leads
 * somewhere, to Enter or to claiming the Player they already are. On its own
 * page the title is the page heading; inside Stats it's the tab's.
 */
export function NoMatchupYet({ on }: { on: "page" | "tab" }) {
  return (
    <div className={`flex flex-col gap-4 p-5${on === "page" ? " h-full" : ""}`}>
      <div>
        <div className="mb-2 flex items-center gap-2">
          {on === "page" ? (
            <h1 className="text-xl font-bold text-zinc-50">Matchup Projection</h1>
          ) : (
            <h2 className="text-base font-semibold text-zinc-50">Matchup Projection</h2>
          )}
          <MetricInfoSheet metric={TERM_INFO.projection} />
        </div>
        <p className="text-sm text-zinc-500">No Matches yet. Enter a Match first.</p>
      </div>
      <RecordMatchButton />
      <GetYourHistoryLink />
    </div>
  );
}
