import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { actsAsAdminOf, seesClub } from "@/lib/services/open-club";
import OpenDisputeCard from "@/components/command/OpenDisputeCard";
import { getOpenDispute } from "@/lib/services/disputes";
import { TabPage } from "@/components/nav/TabPage";
import { fromTab } from "@/components/nav/from-tab";
import { clubDateLabel, clubMomentLabel } from "@/lib/time/club-day";
import { List, ListRow } from "@/components/List";
import { UsersIcon } from "@/components/VectorIcons";
import { Scoreboard, type ScoreboardTeam } from "@/components/match/Scoreboard";

export default async function MatchPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  /** `from=stats` when it was opened from the Stats tab, so Stats stays lit. */
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/start");

  const { id } = await params;
  const tab = fromTab((await searchParams).from);
  const now = new Date();

  const match = await prisma.match.findUnique({
    where: { id },
    include: {
      participants: { include: { player: true }, orderBy: { team: "asc" } },
      games: { orderBy: { gameOrder: "asc" } },
      enteredBy: { select: { displayName: true } },
    },
  });

  if (!match) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-6">
        <p className="text-zinc-400">Match not found.</p>
        <Link href="/" className="mt-4 text-small text-meta underline">← Back</Link>
      </div>
    );
  }

  // Each Club sees only its own Matches (#53): its Players and Recorder still see it.
  const inMatch =
    match.enteredByUserId === session.user.id || match.participants.some((p) => p.player.userId === session.user.id);
  if (!inMatch && !(await seesClub(prisma, session.user.id, match.clubId))) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-6">
        <p className="text-zinc-400">Match not found.</p>
        <Link href="/" className="mt-4 text-small text-meta underline">← Back</Link>
      </div>
    );
  }

  if (match.voidedAt) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-6">
        <p className="text-zinc-400">This match is no longer available.</p>
        <Link href="/" className="mt-4 text-small text-meta underline">← Back</Link>
      </div>
    );
  }

  // Its Players, its Recorder and Admins see an open Dispute and its proposal.
  const seesDispute = inMatch || (await actsAsAdminOf(prisma, session.user.id, match.clubId));
  const dispute = seesDispute ? await getOpenDispute(match.id) : null;

  // Each Player's Rating change from this Match. A recompute keeps one snapshot per Player and
  // Match, so it's this Match's snapshot less the one from their Match just before (by date, then
  // by when it was recorded), whichever run replayed each.
  const deltaByPlayerId = new Map<string, number | null>();
  const thisSnapshots = await prisma.ratingSnapshot.findMany({ where: { matchId: match.id } });
  await Promise.all(
    thisSnapshots.map(async (s) => {
      const prev = await prisma.ratingSnapshot.findFirst({
        where: {
          playerId: s.playerId,
          OR: [
            { matchDate: { lt: match.matchDate } },
            { matchDate: match.matchDate, match: { createdAt: { lt: match.createdAt } } },
          ],
        },
        orderBy: [{ matchDate: "desc" }, { match: { createdAt: "desc" } }],
      });
      deltaByPlayerId.set(s.playerId, prev != null ? s.rating - prev.rating : null);
    }),
  );

  // ---------------------------------------------------------------------------
  // Derived display values
  // ---------------------------------------------------------------------------
  // The winners are the Team that won more Games; a Match split evenly goes to the most points.
  const gamesWon = (team: 1 | 2) => match.games.filter((g) => (team === 1 ? g.team1Score > g.team2Score : g.team2Score > g.team1Score)).length;
  const pointsOf = (team: 1 | 2) => match.games.map((g) => (team === 1 ? g.team1Score : g.team2Score));
  const total = (team: 1 | 2) => pointsOf(team).reduce((a, b) => a + b, 0);
  const lead = gamesWon(1) - gamesWon(2) || total(1) - total(2);
  const winners: 1 | 2 = lead >= 0 ? 1 : 2;
  const team = (team: 1 | 2): ScoreboardTeam => ({
    won: team === winners && lead !== 0,
    players: match.participants
      .filter((p) => p.team === team)
      .map((p) => ({ id: p.playerId, name: p.player.displayName, change: deltaByPlayerId.get(p.playerId) ?? null })),
    points: pointsOf(team),
  });
  const teams: [ScoreboardTeam, ScoreboardTeam] = winners === 1 ? [team(1), team(2)] : [team(2), team(1)];

  const date = clubDateLabel(match.matchDate, now);
  const gameCount = match.games.length > 1 ? `${match.games.length} Games` : null;
  const underHeadline = [match.tag && date, gameCount].filter(Boolean).join(" · ");
  const recordedBy = match.enteredByUserId === session.user.id ? "you" : match.enteredBy.displayName;

  // See the Matchup is for the four Players: it starts from the viewer, with the other three picked.
  const me = match.participants.find((p) => p.player.userId === session.user.id);
  const partner = me && match.participants.find((p) => p.team === me.team && p.playerId !== me.playerId);
  const opponents = me ? match.participants.filter((p) => p.team !== me.team) : [];
  const matchupHref =
    partner && opponents.length === 2
      ? `/stats?${new URLSearchParams({ player2: partner.playerId, player3: opponents[0].playerId, player4: opponents[1].playerId })}`
      : null;
  const teamNames = teams.map((t) => t.players.map((p) => p.name).join(" & ")).join(" vs ");
  return (
    <TabPage title="Match" tab={tab}>
      <div className="flex flex-col gap-5 px-5 pt-2 pb-7">
        <div>
          <h2 className="text-headline text-ink">{match.tag ?? date}</h2>
          {underHeadline && <p className="mt-0.5 text-caption text-meta">{underHeadline}</p>}
        </div>

        {dispute && <OpenDisputeCard {...dispute} />}

        <Scoreboard teams={teams} />

        <p className="text-caption text-meta">
          Recorded by {recordedBy} {clubMomentLabel(match.createdAt, now)}.
        </p>

        {matchupHref && (
          <List>
            <ListRow href={matchupHref}>
              <span className="flex items-center gap-3.5">
                <UsersIcon className="shrink-0 text-meta" />
                <span className="flex min-w-0 flex-col">
                  <span className="text-[15px] leading-5 font-semibold text-ink">See the Matchup</span>
                  <span className="truncate text-caption text-meta">{teamNames}</span>
                </span>
              </span>
            </ListRow>
          </List>
        )}
      </div>
    </TabPage>
  );
}
