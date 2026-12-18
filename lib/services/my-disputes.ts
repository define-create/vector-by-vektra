/**
 * The Disputes card on the home screen (spec #15, "Home screen"): the Disputes
 * that concern an Account, because it recorded the Match or raised them. Read
 * fresh each time, unlike the rest of the home screen's data.
 */

import type { DisputeStatus } from "@/app/generated/prisma/client";
import { isCorrectionWindowOpen } from "@/lib/correction-window";
import { prisma } from "@/lib/db";
import { DISPUTE_SELECT, MATCH_RESULT_SELECT, matchResult, toOpenDispute } from "@/lib/services/disputes";
import { startOfClubDayBefore } from "@/lib/time/club-day";

/** A settled Dispute stays on the card until the end of the 7th Club Day after it was settled. */
export const SETTLED_DAYS = 7;

interface CardDispute {
  id: string;
  raisedBy: string;
  /** Raised by the Account looking at it. */
  mine: boolean;
  /** ISO time. */
  raisedAt: string;
  event: string | null;
  /** The result it's about, as recorded. */
  recorded: string;
  /** The result proposed. */
  proposed: string;
  note: string | null;
}

export interface MyOpenDispute extends CardDispute {
  /** Null when it's the Account looking at it. */
  recordedBy: string | null;
  /** The Account recorded the Match and can still fix it. */
  canAccept: boolean;
}

export interface MySettledDispute extends CardDispute {
  outcome: Exclude<DisputeStatus, "open">;
  settledAt: string;
  /** The result that replaced the recorded one, or null when nothing did. */
  correction: string | null;
  /** Nothing replaced it because an Admin made the Match Void. */
  removed: boolean;
}

export interface MyDisputes {
  /** Open, on Matches the Account recorded. The newest first, as in each list. */
  onMyMatches: MyOpenDispute[];
  /** Open, raised by the Account on Matches others recorded. */
  raisedByMe: MyOpenDispute[];
  /** Either kind, settled in the last 7 days. */
  settled: MySettledDispute[];
}

export async function getMyDisputes(userId: string, now: Date = new Date()): Promise<MyDisputes> {
  const rows = await prisma.dispute.findMany({
    where: {
      AND: [
        { OR: [{ raisedByUserId: userId }, { match: { enteredByUserId: userId } }] },
        {
          OR: [
            { status: "open", match: { voidedAt: null } },
            { status: { not: "open" }, settledAt: { gte: startOfClubDayBefore(now, SETTLED_DAYS) } },
          ],
        },
      ],
    },
    orderBy: { raisedAt: "desc" },
    select: {
      ...DISPUTE_SELECT,
      raisedByUserId: true,
      status: true,
      settledAt: true,
      match: {
        select: {
          ...MATCH_RESULT_SELECT,
          enteredByUserId: true,
          createdAt: true,
          tag: true,
          voidedAt: true,
          enteredBy: { select: { displayName: true } },
        },
      },
      correction: { select: MATCH_RESULT_SELECT },
    },
  });

  const lists: MyDisputes = { onMyMatches: [], raisedByMe: [], settled: [] };
  for (const row of rows) {
    const { match, correction } = row;
    const { id, raisedBy, proposed, note } = toOpenDispute(row);
    const dispute: CardDispute = {
      id,
      raisedBy,
      mine: row.raisedByUserId === userId,
      raisedAt: row.raisedAt.toISOString(),
      event: match.tag,
      recorded: matchResult(match),
      proposed,
      note,
    };
    if (row.status !== "open") {
      lists.settled.push({
        ...dispute,
        outcome: row.status,
        settledAt: (row.settledAt ?? row.raisedAt).toISOString(),
        correction: correction && matchResult(correction),
        removed: row.status === "adjusted" && !correction,
      });
      continue;
    }
    const recordedIt = match.enteredByUserId === userId;
    const canAccept = recordedIt && isCorrectionWindowOpen(match.createdAt, now);
    const open = { ...dispute, recordedBy: recordedIt ? null : match.enteredBy.displayName, canAccept };
    (recordedIt ? lists.onMyMatches : lists.raisedByMe).push(open);
  }
  lists.settled.sort((a, b) => b.settledAt.localeCompare(a.settledAt));
  return lists;
}
