import { getCommandData, type CommandData } from "@/lib/services/command";
import { disputedMatchIds } from "@/lib/services/disputes";
import { RecentMatchesList } from "@/components/command/RecentMatchesList";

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
    <div className="px-5 pb-5 pt-6">
      <RecentMatchesList
        matches={data.recentMatchHistory}
        disputedIds={disputedIds}
        opensMatches={opensMatches}
      />
    </div>
  );
}
