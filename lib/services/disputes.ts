/**
 * Disputes in the database: raising one, reading the open one on a Match, and
 * which Matches to mark as Disputed. Settling them comes with #48 and #49.
 *
 * The open Dispute of a Match is read fresh each time, never from the cached
 * screen data, so the Disputed mark is right on every screen at once.
 */

import { Prisma, type PrismaClient } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/db";
import { resultText } from "@/lib/dispute";
import { writeAuditEvent } from "@/lib/services/audit";

/** For a Match query: whether it has an open Dispute. */
export const OPEN_DISPUTE = { where: { status: "open" }, select: { id: true }, take: 1 } as const;

/** One Player of a proposed result: an existing Player's id, or a confirmed new name. */
export type ProposedPlayer = { playerId: string } | { newName: string };

export interface Proposal {
  team1: ProposedPlayer[];
  team2: ProposedPlayer[];
  score: { team1Score: number; team2Score: number };
  note: string | null;
}

const DISPUTE_SELECT = {
  id: true,
  raisedAt: true,
  raisedBy: { select: { displayName: true } },
  team1Score: true,
  team2Score: true,
  note: true,
  players: { select: { team: true, newName: true, player: { select: { displayName: true } } } },
} as const;

type DisputeRow = Prisma.DisputeGetPayload<{ select: typeof DISPUTE_SELECT }>;

export interface OpenDispute {
  id: string;
  raisedAt: Date;
  raisedBy: string;
  /** The proposed result, e.g. "Sam & Jordan beat Riley & Casey (new) 11–7". */
  proposed: string;
  note: string | null;
}

function toOpenDispute(row: DisputeRow): OpenDispute {
  const team = (n: number) =>
    row.players
      .filter((p) => p.team === n)
      .map((p) => p.player?.displayName ?? `${p.newName ?? "Unknown"} (new)`)
      .sort();
  return {
    id: row.id,
    raisedAt: row.raisedAt,
    raisedBy: row.raisedBy.displayName,
    proposed: resultText(team(1), team(2), [row]),
    note: row.note,
  };
}

/**
 * Saves the Dispute and its audit event together. Null when the Match already
 * has an open one: the database allows one, even for simultaneous requests.
 * The Match isn't touched, so it keeps counting.
 */
export async function raiseDispute(matchId: string, userId: string, proposal: Proposal): Promise<OpenDispute | null> {
  const players = [
    ...proposal.team1.map((p) => ({ team: 1, ...p })),
    ...proposal.team2.map((p) => ({ team: 2, ...p })),
  ];
  try {
    const row = await prisma.$transaction(async (tx) => {
      const created = await tx.dispute.create({
        data: {
          matchId,
          raisedByUserId: userId,
          ...proposal.score,
          note: proposal.note,
          players: { createMany: { data: players } },
        },
        select: DISPUTE_SELECT,
      });
      await writeAuditEvent(
        {
          entityType: "Match",
          entityId: matchId,
          actionType: "raise_dispute",
          adminUserId: userId,
          metadata: { disputeId: created.id },
        },
        tx,
      );
      return created;
    });
    return toOpenDispute(row);
  } catch (err) {
    if ((err as { code?: string }).code === "P2002") return null;
    throw err;
  }
}

export async function getOpenDispute(matchId: string): Promise<OpenDispute | null> {
  const row = await prisma.dispute.findFirst({ where: { matchId, status: "open" }, select: DISPUTE_SELECT });
  return row && toOpenDispute(row);
}

/** The Matches to mark as Disputed for this Account: those its Player is in, or that it recorded. */
export async function disputedMatchIds(
  userId: string,
  db: Pick<PrismaClient, "dispute"> = prisma,
): Promise<Set<string>> {
  const open = await db.dispute.findMany({
    where: {
      status: "open",
      match: {
        voidedAt: null,
        OR: [{ participants: { some: { player: { userId, deletedAt: null } } } }, { enteredByUserId: userId }],
      },
    },
    select: { matchId: true },
  });
  return new Set(open.map((d) => d.matchId));
}
