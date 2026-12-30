import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { actsAsAdminOf, seesClub } from "@/lib/services/open-club";
import { DisputeNotice } from "@/components/match/DisputeNotice";
import { BARRING_DISPUTES, getOpenDispute } from "@/lib/services/disputes";
import { DISPUTE_DAYS, disputeBar, proposalAsShown } from "@/lib/dispute";
import { isCorrectionWindowOpen } from "@/lib/correction-window";
import { TabPage } from "@/components/nav/TabPage";
import { fromTab } from "@/components/nav/from-tab";
import { clubDateLabel, clubMomentLabel, startOfClubDayBefore } from "@/lib/time/club-day";
import { List, ListRow } from "@/components/List";
import { AlertTriangleIcon, UsersIcon } from "@/components/VectorIcons";
import { EmptyScreen } from "@/components/EmptyScreen";
import { ButtonLink } from "@/components/Button";
import { Scoreboard, type ScoreboardTeam } from "@/components/match/Scoreboard";

export default async function MatchPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  /** The tab the app opened it from (`from=home` or `from=stats`), which stays lit; none from outside the app. */
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/start");

  const { id } = await params;
  const { from } = await searchParams;
  const tab = fromTab(from);
  const now = new Date();
  /** The page, in its top bar and tab bar. */
  const frame = (children: React.ReactNode) => (
    <TabPage title="Match" tab={tab} openedInApp={from !== undefined}>
      <div className="flex min-h-full flex-col gap-5 px-5 pt-2 pb-7">{children}</div>
    </TabPage>
  );

  const match = await prisma.match.findUnique({
    where: { id },
    include: {
      participants: { include: { player: true }, orderBy: { team: "asc" } },
      games: { orderBy: { gameOrder: "asc" } },
      enteredBy: { select: { displayName: true } },
      disputes: BARRING_DISPUTES,
    },
  });

  if (!match) {
    return frame(
      <EmptyScreen icon={AlertTriangleIcon} title="Match not found">
        It may be in a Club you&apos;re not in.
      </EmptyScreen>,
    );
  }

  // Each Club sees only its own Matches (#53): its Players and Recorder still see it.
  const inMatch = match.enteredByUserId === session.user.id || match.participants.some((p) => p.player.userId === session.user.id);
  if (!inMatch && !(await seesClub(prisma, session.user.id, match.clubId))) {
    return frame(
      <EmptyScreen icon={AlertTriangleIcon} title="Match not found">
        It may be in a Club you&apos;re not in.
      </EmptyScreen>,
    );
  }

  if (match.voidedAt) {
    return frame(
      <EmptyScreen icon={AlertTriangleIcon} title="This Match is no longer available">
        It was Voided, so it no longer counts.
      </EmptyScreen>,
    );
  }

  // Its Players, its Recorder and Admins see an open Dispute and its proposal.
  const seesDispute = inMatch || (await actsAsAdminOf(prisma, session.user.id, match.clubId));
  const dispute = seesDispute ? await getOpenDispute(match.id) : null;

  // Each Player's Rating change from this Match. A recompute keeps one snapshot per Player and
  // Match, so it's this Match's snapshot less the one from their Match just before (by date, then
  // by when it was recorded), whichever run replayed each.
  const deltaByPlayerId = new Map<string, number | null>();
  const thisSnapshots = await prisma.ratingSnapshot.findMany({
    where: { matchId: match.id },
  });
  await Promise.all(
    thisSnapshots.map(async (s) => {
      const prev = await prisma.ratingSnapshot.findFirst({
        where: {
          playerId: s.playerId,
          OR: [
            { matchDate: { lt: match.matchDate } },
            {
              matchDate: match.matchDate,
              match: { createdAt: { lt: match.createdAt } },
            },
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
  const points = {
    1: match.games.map((g) => g.team1Score),
    2: match.games.map((g) => g.team2Score),
  };
  const gamesWon = (team: 1 | 2) => points[team].filter((p, g) => p > points[team === 1 ? 2 : 1][g]).length;
  const total = (team: 1 | 2) => points[team].reduce((a, b) => a + b, 0);
  /** Team 1's lead over Team 2: in Games won, or in points when the Games are split evenly. */
  const team1Lead = gamesWon(1) - gamesWon(2) || total(1) - total(2);
  const winners: 1 | 2 = team1Lead >= 0 ? 1 : 2;
  const scoreboardTeam = (team: 1 | 2): ScoreboardTeam => ({
    won: team === winners && team1Lead !== 0,
    players: match.participants
      .filter((p) => p.team === team)
      .map((p) => ({
        id: p.playerId,
        name: p.player.displayName,
        change: deltaByPlayerId.get(p.playerId) ?? null,
      })),
    points: points[team],
  });
  const teams: [ScoreboardTeam, ScoreboardTeam] =
    winners === 1 ? [scoreboardTeam(1), scoreboardTeam(2)] : [scoreboardTeam(2), scoreboardTeam(1)];

  const date = clubDateLabel(match.matchDate, now);
  const gameCount = match.games.length > 1 ? `${match.games.length} Games` : null;
  const underHeadline = [match.tag && date, gameCount].filter(Boolean).join(" · ");
  const isRecorder = match.enteredByUserId === session.user.id;
  const recordedBy = isRecorder ? "you" : match.enteredBy.displayName;
  // Its Recorder can fix it, and accept a Dispute on it, until midnight on the day they recorded it.
  const recorderCanFix = isCorrectionWindowOpen(match.createdAt, now);

  // See the Matchup is for the four Players: it starts from the viewer, with the other three picked.
  const me = match.participants.find((p) => p.player.userId === session.user.id);
  const partner = me && match.participants.find((p) => p.team === me.team && p.playerId !== me.playerId);
  const opponents = me ? match.participants.filter((p) => p.team !== me.team) : [];
  const matchupHref =
    partner && opponents.length === 2
      ? `/stats?${new URLSearchParams({ player2: partner.playerId, player3: opponents[0].playerId, player4: opponents[1].playerId })}`
      : null;
  const teamNames = teams.map((t) => t.players.map((p) => p.name).join(" & ")).join(" vs ");

  // The one thing to do on it, if there is one: its Recorder edits it on the day, and a Player it
  // was recorded for disputes it within its 7 days. Who can, and until when, are as everywhere else.
  const todo = isRecorder
    ? recorderCanFix && {
        line: "You can edit it until midnight. After that, ask an Admin.",
        label: "Edit the score",
        href: `/enter/edit/${match.id}`,
      }
    : disputeBar(match, { userId: session.user.id, playerId: me?.playerId ?? null }, now) === null && {
        line: `Wrong score? You can dispute it until ${clubDateLabel(lastDayToDispute(match.matchDate), now)}.`,
        label: "Dispute the score",
        href: `/enter/dispute/${match.id}`,
      };

  // An open Dispute's score goes in the scoreboard's order, beside the one recorded when only the
  // score changes. Its Recorder accepts it on the day; after that an Admin settles it.
  const disputeNotice = dispute && (() => {
    const proposal = proposalAsShown([teams[0].players.map((p) => p.id), teams[1].players.map((p) => p.id)], dispute.sides);
    const recordedScore = teams[0].points.map((p, g) => `${p}–${teams[1].points[g]}`).join(", ");
    const mine = dispute.raisedByUserId === session.user.id;
    const settles = !recorderCanFix
      ? "An Admin settles it."
      : isRecorder
        ? "Accept by midnight, or an Admin settles it."
        : `${match.enteredBy.displayName} can accept it by midnight, or an Admin settles it.`;
    return (
      <DisputeNotice
        title={mine ? "You dispute the score" : `${dispute.raisedBy} disputes the score`}
        said={`${mine ? "You say" : "They say"} ${proposal.text}${proposal.samePlayers ? `, not ${recordedScore}` : ""}.`}
        note={dispute.note}
        settles={`${settles} Until then the Match counts as recorded.`}
        accept={
          isRecorder && recorderCanFix
            ? { disputeId: dispute.id, label: `Accept ${proposal.score}`, query: from === undefined ? "" : `?from=${tab}` }
            : undefined
        }
      />
    );
  })();
  return frame(
    <>
      <div>
        <h2 className="text-headline text-ink">{match.tag ?? date}</h2>
        {underHeadline && <p className="mt-0.5 text-caption text-meta">{underHeadline}</p>}
      </div>

      {disputeNotice}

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

      {todo && (
        <div className="mt-auto flex flex-col gap-2">
          <p className="text-center text-caption text-meta">{todo.line}</p>
          <ButtonLink kind="secondary" full href={todo.href}>
            {todo.label}
          </ButtonLink>
        </div>
      )}
    </>,
  );
}

/** A moment in the last Club Day a Match played at `matchDate` can be disputed: the 7th after its own. */
function lastDayToDispute(matchDate: Date): Date {
  return new Date(startOfClubDayBefore(matchDate, -DISPUTE_DAYS).getTime() + 12 * 60 * 60 * 1000);
}
