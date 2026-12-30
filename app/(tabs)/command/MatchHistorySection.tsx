import { getCommandData, type CommandData } from "@/lib/services/command";
import { disputedMatchIds } from "@/lib/services/disputes";
import { getMatchRowsWithIds } from "@/lib/services/your-matches";
import { matchMarks, type MatchMarks } from "@/lib/match-marks";
import { RecentMatchesList } from "@/components/command/RecentMatchesList";

/**
 * Home's Recent Matches, with the marks on the Matches that need the Player (#140). A marked Match
 * older than the ones Home loads is read on its own, so it can still go on top.
 */
export default async function MatchHistorySection({ userId }: { userId: string }) {
  const [data, disputed] = await Promise.all([getCommandData(userId), disputedMatchIds(userId)]);
  const now = new Date();
  const marks = matchMarks({ editable: data.editableMatches, disputedIds: disputed, now });
  const loaded = new Set(data.recentMatchHistory.map((m) => m.id));
  const older = await getMatchRowsWithIds(userId, [...marks.keys()].filter((id) => !loaded.has(id)));
  return <MatchHistoryView data={{ ...data, recentMatchHistory: [...data.recentMatchHistory, ...older] }} marks={marks} now={now} />;
}

/** Home's Matches, for data from any source: the Demo shows them too (#74). */
export function MatchHistoryView({
  data,
  marks,
  opensMatches = true,
  now,
}: {
  data: CommandData;
  marks?: MatchMarks;
  now?: Date;
  /** Whether tapping a Match opens its page; the Demo has none. */
  opensMatches?: boolean;
}) {
  return (
    <div className="px-5 pb-5 pt-6">
      <RecentMatchesList
        matches={data.recentMatchHistory}
        marks={marks}
        opensMatches={opensMatches}
        now={now}
      />
    </div>
  );
}
