/**
 * Home's Dispute notices (#141), read fresh each time, unlike the rest of Home's data: each open
 * Dispute on a Match the Account recorded, while it can still accept it, and each settled Dispute
 * it hasn't seen yet.
 */

import type { DisputeStatus } from "@/app/generated/prisma/client";
import { isCorrectionWindowOpen } from "@/lib/correction-window";
import { disputeSays } from "@/lib/dispute";
import { prisma } from "@/lib/db";
import { DISPUTE_ON_MATCH_SELECT, MATCH_RESULT_SELECT, matchResult, toDisputeOnMatch } from "@/lib/services/disputes";
import { startOfClubDayBefore } from "@/lib/time/club-day";

/** A settled Dispute's notice waits this many Club Days for a visit to Home, at most, as the Disputes card's list did. */
const SETTLED_DAYS = 7;

/** A Warning notice, for the Recorder: "Lee Ortiz disputes a score", with Accept and "See the Match". */
export interface DisputeToAccept {
  disputeId: string;
  matchId: string;
  title: string;
  words: string;
  /** "Accept 7–11". */
  accept: string;
}

/** A Done notice, shown once: "Lee Ortiz's Dispute is settled", and how. */
export interface SettledDispute {
  disputeId: string;
  title: string;
  words: string;
}

export interface DisputeNoticeData {
  toAccept: DisputeToAccept[];
  settled: SettledDispute[];
  /** ISO time they were read: seeing them marks what was settled by then as seen. */
  asOf: string;
}

export async function getDisputeNotices(userId: string, now: Date = new Date()): Promise<DisputeNoticeData> {
  const account = await prisma.user.findUnique({ where: { id: userId }, select: { disputesSeenAt: true } });
  const rows = await prisma.dispute.findMany({
    where: {
      OR: [
        // Open on a Match the Account recorded; whether it can still accept it is checked below.
        { status: "open", match: { enteredByUserId: userId, voidedAt: null } },
        {
          status: { not: "open" },
          settledAt: { gte: startOfClubDayBefore(now, SETTLED_DAYS) },
          OR: [{ raisedByUserId: userId }, { match: { enteredByUserId: userId } }],
        },
      ],
    },
    orderBy: { raisedAt: "desc" },
    select: {
      ...DISPUTE_ON_MATCH_SELECT,
      status: true,
      settledAt: true,
      settledByUserId: true,
      match: {
        select: {
          id: true,
          createdAt: true,
          voidedAt: true,
          enteredBy: { select: { player: { select: { displayName: true } } } },
          participants: { select: { team: true, playerId: true } },
          games: { select: { team1Score: true, team2Score: true }, orderBy: { gameOrder: "asc" } },
        },
      },
      correction: { select: MATCH_RESULT_SELECT },
    },
  });

  const seenAt = account?.disputesSeenAt ?? null;
  const toSay = rows.filter(
    (row) => row.status !== "open" && row.settledByUserId !== userId && (!seenAt || (row.settledAt ?? now) > seenAt),
  );
  const undone = await undoneMatches(toSay.filter((row) => row.match.voidedAt !== null).map((row) => row.match.id));
  const settled = toSay.map((row): SettledDispute => ({
    disputeId: row.id,
    title: row.raisedByUserId === userId ? "Your Dispute is settled" : `${row.raisedBy.displayName}'s Dispute is settled`,
    words: settledWords(
      row.status as Exclude<DisputeStatus, "open">,
      row.correction && matchResult(row.correction),
      row.match.voidedAt !== null,
      // Its Recorder settled it by undoing the Match (#149).
      undone.has(row.match.id) ? (row.match.enteredBy.player?.displayName ?? "Its Recorder") : null,
    ),
  }));

  const toAccept = rows
    .filter((row) => row.status === "open" && isCorrectionWindowOpen(row.match.createdAt, now))
    .map((row): DisputeToAccept => {
      const dispute = toDisputeOnMatch(row);
      const { said, score } = disputeSays(row.match, dispute.teams, "They say");
      return {
        disputeId: dispute.id,
        matchId: row.match.id,
        title: `${dispute.raisedBy} disputes a score`,
        words: `${said} Accept by midnight, or an Admin settles it.`,
        accept: `Accept ${score}`,
      };
    });
  return { toAccept, settled, asOf: now.toISOString() };
}

/** Which of these Matches their Recorder took back with Undo (#149), as the audit log says. */
async function undoneMatches(matchIds: string[]): Promise<Set<string>> {
  if (matchIds.length === 0) return new Set();
  const events = await prisma.auditEvent.findMany({
    where: { actionType: "undo_match", entityId: { in: matchIds } },
    select: { entityId: true },
  });
  return new Set(events.map((e) => e.entityId));
}

/**
 * How a settled Dispute ended. A corrected Match is the original Voided, so only a Void without a
 * correction is said: by an Admin, or by its Recorder's Undo, named by `undoneBy`.
 */
function settledWords(status: Exclude<DisputeStatus, "open">, correction: string | null, voided: boolean, undoneBy: string | null): string {
  if (correction) return `The Match is now ${correction}.`;
  if (status === "expired") return "Nobody settled it in time, so the Match stays as recorded.";
  if (status === "adjusted" && voided) return undoneBy ? `${undoneBy} took the Match back, so it no longer counts.` : "An Admin made the Match Void.";
  return "The Match stays as recorded.";
}

/** Home's notices were seen as read at `at`. Never moves back, say from an older tab. */
export async function markDisputesSeen(userId: string, at: Date): Promise<void> {
  await prisma.user.updateMany({
    where: { id: userId, OR: [{ disputesSeenAt: null }, { disputesSeenAt: { lt: at } }] },
    data: { disputesSeenAt: at },
  });
}
