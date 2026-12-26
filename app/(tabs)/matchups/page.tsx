import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { openClubIdOf } from "@/lib/services/open-club";
import { databaseSourceFor } from "@/lib/screen-data/database";
import { recentOpponents } from "@/lib/services/pickers";
import MatchupsClient from "@/components/matchups/MatchupsClient";
import { type SlotPlayer } from "@/components/matchups/PlayerPairSelector";
import { GetYourHistoryLink, RecordMatchButton } from "@/components/new-player/links";

// ---------------------------------------------------------------------------
// Page — server component wrapper
// ---------------------------------------------------------------------------

export default async function MatchupsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/start");
  const clubId = await openClubIdOf(prisma, session.user.id);
  const databaseSource = databaseSourceFor(clubId);

  const myPlayer = await databaseSource.playerOfAccount(session.user.id);

  if (!myPlayer) {
    return (
      <div className="flex h-full flex-col gap-4 p-5">
        <div>
          <h1 className="text-xl font-bold text-zinc-50 mb-2">Matchup Projection</h1>
          <p className="text-sm text-zinc-500">
            No player profile found. Enter a match first.
          </p>
        </div>
        <RecordMatchButton />
        <GetYourHistoryLink />
      </div>
    );
  }

  const recentOpponentList = await recentOpponents(databaseSource, myPlayer.id, { skipOptedOut: true });

  // Pre-population from URL params (e.g., long-press from Command screen)
  const params = await searchParams;
  const p2Id = typeof params.player2 === "string" ? params.player2 : undefined;
  const p3Id = typeof params.player3 === "string" ? params.player3 : undefined;
  const p4Id = typeof params.player4 === "string" ? params.player4 : undefined;

  // Fetch display names for any pre-populated player IDs
  const idsToFetch = [p2Id, p3Id, p4Id].filter(Boolean) as string[];
  const playerMap = new Map<string, { id: string; displayName: string }>();

  if (idsToFetch.length > 0) {
    const players = await databaseSource.players(idsToFetch);
    for (const p of players) playerMap.set(p.id, p);
  }

  function toSlot(id: string | undefined): SlotPlayer | null {
    if (!id) return null;
    const p = playerMap.get(id);
    return p ? { id: p.id, name: p.displayName } : null;
  }

  return (
    <MatchupsClient
      myPlayerId={myPlayer.id}
      recentOpponents={recentOpponentList}
      initialPartner={toSlot(p2Id)}
      initialOpp1={toSlot(p3Id)}
      initialOpp2={toSlot(p4Id)}
      canInvite={session.user.guest !== true}
    />
  );
}
