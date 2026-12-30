import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { TabPage } from "@/components/nav/TabPage";
import { YOUR_MATCHES_PAGE_SIZE, YourMatchesList } from "@/components/command/YourMatchesList";
import { getYourMatches } from "@/lib/services/your-matches";
import { disputedMatchIds } from "@/lib/services/disputes";
import { matchMarks } from "@/lib/match-marks";

/** How many Matches to show: the address's `shown`, or the first 30. */
function shownOf(shown: string | string[] | undefined): number {
  const n = Number(shown);
  return Number.isInteger(n) && n > YOUR_MATCHES_PAGE_SIZE ? n : YOUR_MATCHES_PAGE_SIZE;
}

/**
 * Your Matches (#138), opened by See all on Home: a page inside the Home tab, so Home stays lit.
 * Show more asks for 30 more in the address, so Back from a Match's page finds them still shown.
 */
export default async function YourMatchesPage({
  searchParams,
}: {
  /** `from=home` when Home opened it; `shown`, how many Matches Show more has reached. */
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/start");
  const userId = session.user.id;

  const { from, shown: shownParam } = await searchParams;
  const shown = shownOf(shownParam);
  const [{ matches, hasMore, recordedToday }, disputed] = await Promise.all([getYourMatches(userId, shown), disputedMatchIds(userId)]);
  const now = new Date();

  return (
    <TabPage title="Your Matches" tab="home" openedInApp={from !== undefined} keepsPlace>
      <div className="px-5 pt-2 pb-7">
        <YourMatchesList
          matches={matches}
          hasMore={hasMore}
          shown={shown}
          openedFrom={typeof from === "string" ? from : undefined}
          marks={matchMarks({ editable: recordedToday, disputedIds: disputed, now })}
          now={now}
        />
      </div>
    </TabPage>
  );
}
