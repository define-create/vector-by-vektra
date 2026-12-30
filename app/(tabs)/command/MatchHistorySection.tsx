import { getCommandData, type CommandData } from "@/lib/services/command";
import { disputedMatchIds } from "@/lib/services/disputes";
import { RecentPerformanceDots } from "@/components/command/RecentPerformanceDots";
import { RecentMatchesList } from "@/components/command/RecentMatchesList";
import { MetricInfoSheet } from "@/components/command/MetricInfoSheet";
import { METRIC_INFO, pct } from "./helpers";

export default async function MatchHistorySection({ userId }: { userId: string }) {
  const [data, disputed] = await Promise.all([getCommandData(userId), disputedMatchIds(userId)]);
  return <MatchHistoryView data={data} disputedIds={[...disputed]} />;
}

/** Home's Matches, for data from any source: the Demo shows them too (#74). */
export function MatchHistoryView({
  data,
  disputedIds = [],
  opensMatches = true,
}: {
  data: CommandData;
  disputedIds?: string[];
  /** Whether tapping a Match opens its page; the Demo has none. */
  opensMatches?: boolean;
}) {
  return (
    <div className="px-5 pb-5 flex flex-col gap-4 pt-4">

      {data.recentMatchHistory.length > 0 && (
        <div>
          <p className="text-xs uppercase tracking-widest text-zinc-500 mb-2">Recent Performance</p>
          <RecentPerformanceDots matches={data.recentMatchHistory} />
          {data.upcomingProbability !== null && (
            <div className="mt-2 text-sm text-zinc-500 text-center flex items-center justify-center gap-3">
              Next match win probability:{" "}
              <span className="font-semibold text-zinc-200">{pct(data.upcomingProbability, 0)}</span>
              <MetricInfoSheet metric={METRIC_INFO.winProb} />
            </div>
          )}
        </div>
      )}

      <RecentMatchesList
        matches={data.recentMatchHistory}
        disputedIds={disputedIds}
        opensMatches={opensMatches}
      />
    </div>
  );
}
