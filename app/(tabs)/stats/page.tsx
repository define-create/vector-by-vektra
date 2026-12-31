import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { actsAsAdminOf, openClubIdOf } from "@/lib/services/open-club";
import { databaseSourceFor } from "@/lib/screen-data/database";
import { eventTags, lastEventPlayed, recentOpponents, type RecentPlayer } from "@/lib/services/pickers";
import StatsTabView from "@/components/stats/StatsTabView";
import { getNewPlayerState } from "@/lib/services/preview-mode";
import { buildDemoTrajectoryData } from "@/lib/services/demo-command-data";
import { type SlotPlayer } from "@/components/matchups/PlayerPairSelector";
import { openingStatsTab } from "@/components/stats/stats-tabs";

// ---------------------------------------------------------------------------
// Page — server component
// ---------------------------------------------------------------------------

export default async function StatsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/start");

  const clubId = await openClubIdOf(prisma, session.user.id);
  const databaseSource = databaseSourceFor(clubId);
  const isAdmin = await actsAsAdminOf(prisma, session.user.id, clubId);

  const myPlayer = await databaseSource.playerOfAccount(session.user.id);

  // A new Player sees labelled example numbers in Match Stats (#72).
  const newPlayer = await getNewPlayerState(session.user.id);
  const preview = newPlayer.isNew ? buildDemoTrajectoryData(newPlayer.displayName ?? session.user.name ?? "You") : undefined;

  const [eventTagList, lastEvent] = await Promise.all([
    eventTags(databaseSource, { isAdmin, playerId: myPlayer?.id ?? null }),
    lastEventPlayed(databaseSource, myPlayer?.id ?? null),
  ]);

  const params = await searchParams;
  const p2Id = typeof params.player2 === "string" ? params.player2 : undefined;
  const p3Id = typeof params.player3 === "string" ? params.player3 : undefined;
  const p4Id = typeof params.player4 === "string" ? params.player4 : undefined;

  let recentOpponentList: RecentPlayer[] = [];
  let initialPartner: SlotPlayer | null = null;
  let initialOpp1: SlotPlayer | null = null;
  let initialOpp2: SlotPlayer | null = null;

  if (myPlayer) {
    recentOpponentList = await recentOpponents(databaseSource, myPlayer.id, { skipOptedOut: false });

    const idsToFetch = [p2Id, p3Id, p4Id].filter(Boolean) as string[];
    const playerMap = new Map<string, { id: string; displayName: string; claimed: boolean }>();

    if (idsToFetch.length > 0) {
      const players = await databaseSource.players(idsToFetch);
      for (const p of players) playerMap.set(p.id, p);
    }

    function toSlot(id: string | undefined): SlotPlayer | null {
      if (!id) return null;
      const p = playerMap.get(id);
      return p ? { id: p.id, name: p.displayName, claimed: p.claimed } : null;
    }

    initialPartner = toSlot(p2Id);
    initialOpp1 = toSlot(p3Id);
    initialOpp2 = toSlot(p4Id);
  }

  return (
    <StatsTabView
      myPlayerId={myPlayer?.id ?? null}
      recentOpponents={recentOpponentList}
      initialPartner={initialPartner}
      initialOpp1={initialOpp1}
      initialOpp2={initialOpp2}
      initialTab={openingStatsTab(params)}
      canInvite={session.user.guest !== true}
      eventTags={eventTagList}
      lastEvent={lastEvent}
      preview={preview}
    />
  );
}
