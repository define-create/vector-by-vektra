import { type NextRequest, NextResponse, after } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { MAX_NOTE_LENGTH, disputeBar, resultText, type DisputeBar } from "@/lib/dispute";
import { sendDisputeNotification } from "@/lib/email";
import { checkBatch, isExistingPlayer } from "@/lib/services/batch-check";
import { BARRING_DISPUTES, raiseDispute, type OpenDispute, type ProposedPlayer } from "@/lib/services/disputes";
import { parseBatch } from "@/lib/services/match-batch";
import { canonicalTeamsAndScore } from "@/lib/services/matchFingerprint";
import { adminEmails } from "@/lib/services/club-roles";
import { closedClubReply, refusalReply } from "@/lib/replies";

// ---------------------------------------------------------------------------
// POST /api/matches/[id]/dispute — a Player proposes the right result (#47).
//
// { team1, team2, score, note? }, the Teams and score as in one Match of
// POST /api/matches. The Match isn't changed and no Rating is recalculated: it
// keeps counting until the Dispute is settled (ADR 0001). The Admins are
// emailed after the response.
// ---------------------------------------------------------------------------

const LOG = "[POST /api/matches/[id]/dispute]";

const BARRED: Record<DisputeBar, { status: number; message: string }> = {
  not_in_match: { status: 403, message: "Only a Player in this Match can dispute it." },
  recorded_by_you: {
    status: 403,
    message: "You recorded this Match, so you can’t dispute it. Fix it on the day you recorded it, or ask an Admin.",
  },
  void: { status: 409, message: "This Match no longer counts, so it can’t be disputed." },
  already_disputed: { status: 409, message: "This Match is already disputed." },
  too_late: { status: 403, message: "A Match can be disputed for 7 days after it was played." },
  expired: {
    status: 409,
    message: "A Dispute on this Match expired because nobody settled it in time, so the Match stays as recorded.",
  },
};

const barred = (bar: DisputeBar) =>
  NextResponse.json({ error: bar, message: BARRED[bar].message }, { status: BARRED[bar].status });

const badRequest = (message: string) => NextResponse.json({ error: "invalid_request", message }, { status: 400 });

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const receivedAt = new Date();
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = session.user.id;
  const { id } = await params;

  const body = (await req.json().catch(() => null)) as { note?: unknown } | null;
  const parsed = parseBatch({ matches: [body] });
  if (!parsed.ok) return badRequest("The right result needs two Teams of two Players, and a score.");
  if (body?.note != null && typeof body.note !== "string") return badRequest("The note must be text.");
  const note = body?.note?.trim() || null;
  if (note && note.length > MAX_NOTE_LENGTH) return badRequest(`A note can have at most ${MAX_NOTE_LENGTH} characters.`);

  try {
    const account = await prisma.user.findUnique({
      where: { id: userId },
      select: { player: { select: { id: true, deletedAt: true } } },
    });
    const playerId = account?.player && !account.player.deletedAt ? account.player.id : null;

    const match = await prisma.match.findUnique({
      where: { id },
      select: {
        enteredByUserId: true,
        clubId: true,
        club: { select: { name: true, closedAt: true } },
        voidedAt: true,
        matchDate: true,
        tag: true,
        enteredBy: { select: { displayName: true } },
        participants: { select: { playerId: true, team: true, player: { select: { displayName: true } } } },
        games: { select: { team1Score: true, team2Score: true }, orderBy: { gameOrder: "asc" } },
        disputes: BARRING_DISPUTES,
      },
    });
    if (!match) return NextResponse.json({ error: "not_found", message: "Match not found." }, { status: 404 });
    if (match.club.closedAt) return closedClubReply();
    const bar = disputeBar(match, { userId, playerId }, receivedAt);
    if (bar) return barred(bar);

    // The same checks as recording it. `trusted`: the right result may be that
    // the Player didn't play. `keep`: it's expected to look like the Match.
    const proposed = { ...parsed.batch.matches[0]!, keep: true };
    const checked = await checkBatch(prisma, [proposed], null, { userId, playerId, trusted: true }, receivedAt, { id: match.clubId });
    if (checked.refusal) return refusalReply(checked.refusal);
    const [teams] = checked.teamKeys;
    const [games] = checked.games;

    const recorded = (team: number) => match.participants.filter((p) => p.team === team);
    const idsOf = (team: number) => recorded(team).map((p) => p.playerId) as [string, string];
    const namesOf = (team: number) => recorded(team).map((p) => p.player.displayName).sort();
    const before = canonicalTeamsAndScore(idsOf(1), idsOf(2), match.games);
    const proposal = canonicalTeamsAndScore(teams!.team1, teams!.team2, games!);
    if (before.teams === proposal.teams && before.scores === proposal.scores) {
      const message = "This is how the Match was recorded. Change what’s wrong first.";
      return NextResponse.json({ error: "unchanged", message }, { status: 422 });
    }

    const proposedPlayer = (key: string): ProposedPlayer =>
      isExistingPlayer(key) ? { playerId: key } : { newName: checked.newNames.get(key.slice("new:".length))! };
    const dispute = await raiseDispute(id, userId, {
      team1: teams!.team1.map(proposedPlayer),
      team2: teams!.team2.map(proposedPlayer),
      score: games![0]!,
      note,
    });
    if (!dispute) return barred("already_disputed");

    const recordedResult = resultText(namesOf(1), namesOf(2), match.games);
    after(() =>
      emailAdmins(dispute, {
        id,
        clubId: match.clubId,
        club: match.club.name,
        event: match.tag,
        recordedBy: match.enteredBy.displayName,
        recordedResult,
      }),
    );
    return NextResponse.json({ ok: true, disputeId: dispute.id }, { status: 201 });
  } catch (error) {
    console.error(`${LOG} Error:`, error);
    return NextResponse.json({ error: "failed", message: "Your Dispute wasn’t sent. Try again." }, { status: 500 });
  }
}

/** Tells the Admins of the Match's Club (#82). The Dispute is saved either way. */
async function emailAdmins(
  dispute: OpenDispute,
  match: { id: string; clubId: string; club: string; event: string | null; recordedBy: string; recordedResult: string },
) {
  try {
    const admins = await adminEmails(prisma, match.clubId);
    await sendDisputeNotification({
      matchId: match.id,
      event: match.event,
      recordedBy: match.recordedBy,
      recordedResult: match.recordedResult,
      raisedBy: dispute.raisedBy,
      proposedResult: dispute.proposed,
      note: dispute.note,
      club: match.club,
      adminEmails: admins,
    });
  } catch (err) {
    console.error(`${LOG} Emailing the Admins failed (non-fatal):`, err);
  }
}
