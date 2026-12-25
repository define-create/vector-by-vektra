import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import DisputeView, { type RecordedResult } from "@/components/enter/match/DisputeView";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { disputeBar, resultText } from "@/lib/dispute";
import type { DraftPlayer } from "@/lib/enter/draft";
import { BARRING_DISPUTES } from "@/lib/services/disputes";
import { readRoster } from "@/lib/services/roster";
import { clubMomentLabel } from "@/lib/time/club-day";

export const dynamic = "force-dynamic";

export default async function DisputeMatchPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/sign-in");
  const userId = session.user.id;
  const { id } = await params;
  const now = new Date();

  const [me, match] = await Promise.all([
    prisma.player.findFirst({ where: { userId, deletedAt: null }, select: { id: true, displayName: true } }),
    prisma.match.findUnique({
      where: { id },
      select: {
        clubId: true,
        enteredByUserId: true,
        voidedAt: true,
        matchDate: true,
        createdAt: true,
        tag: true,
        enteredBy: { select: { displayName: true } },
        participants: { select: { playerId: true, team: true, player: { select: { displayName: true } } } },
        games: { select: { team1Score: true, team2Score: true }, orderBy: { gameOrder: "asc" } },
        disputes: BARRING_DISPUTES,
      },
    }),
  ]);
  if (!me || !match) redirect("/command");
  const bar = disputeBar(match, { userId, playerId: me.id }, now);
  if (bar) redirect(bar === "already_disputed" ? `/match/${id}` : "/command");

  // The copy to change: this Player's Team first, themselves first in it.
  const myTeam = match.participants.find((p) => p.playerId === me.id)!.team;
  const seats = [...match.participants].sort(
    (a, b) =>
      Number(b.team === myTeam) - Number(a.team === myTeam) ||
      Number(b.playerId === me.id) - Number(a.playerId === me.id) ||
      a.player.displayName.localeCompare(b.player.displayName),
  );
  const players = seats.map(
    (p): DraftPlayer =>
      p.playerId === me.id
        ? { kind: "me", name: me.displayName }
        : { kind: "player", id: p.playerId, name: p.player.displayName },
  );
  if (players.length !== 4) redirect("/command");

  const namesOf = (team: number) =>
    match.participants.filter((p) => p.team === team).map((p) => p.player.displayName).sort();
  const only = match.games.length === 1 ? match.games[0]! : null;
  const recorded: RecordedResult = {
    id,
    players: players as RecordedResult["players"],
    scores: !only ? [null, null] : myTeam === 1 ? [only.team1Score, only.team2Score] : [only.team2Score, only.team1Score],
    text: resultText(namesOf(1), namesOf(2), match.games),
    details: `Recorded by ${match.enteredBy.displayName} ${clubMomentLabel(match.createdAt, now)}${match.tag ? ` · ${match.tag}` : ""}`,
  };

  const roster = match.tag ? await readRoster(prisma, match.tag, userId, match.clubId) : [];
  return (
    <DisputeView
      recorded={recorded}
      me={{ playerId: me.id, name: me.displayName }}
      roster={roster.map((p): DraftPlayer =>
        p.you ? { kind: "me", name: me.displayName } : { kind: "player", id: p.id, name: p.displayName },
      )}
    />
  );
}
