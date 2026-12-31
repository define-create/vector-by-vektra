/**
 * Disputes in the database: raising one, reading the open one on a Match, and
 * which Matches to mark as Disputed. Settling is in settle-dispute.ts.
 *
 * The open Dispute of a Match is read fresh each time, never from the cached
 * screen data, so the Disputed mark is right on every screen at once.
 */

import { Prisma, type DisputeStatus, type PrismaClient } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/db";
import { resultText, type ProposedTeam } from "@/lib/dispute";
import { writeAuditEvent } from "@/lib/services/audit";

/** For a Match query: its open Dispute, and any that expired. Either bars a new one. */
export const BARRING_DISPUTES = {
  where: { status: { in: ["open", "expired"] as DisputeStatus[] } },
  select: { status: true as const },
};

/** One Player of a proposed result: an existing Player's id, or a confirmed new name. */
export type ProposedPlayer = { playerId: string } | { newName: string };

export interface Proposal {
  team1: ProposedPlayer[];
  team2: ProposedPlayer[];
  score: { team1Score: number; team2Score: number };
  note: string | null;
}

export const DISPUTE_SELECT = {
  id: true,
  raisedAt: true,
  raisedBy: { select: { displayName: true } },
  team1Score: true,
  team2Score: true,
  note: true,
  players: { select: { team: true, newName: true, player: { select: { displayName: true } } } },
} as const;

/** For a Match query: what matchResult needs. */
export const MATCH_RESULT_SELECT = {
  participants: { select: { team: true, player: { select: { id: true, displayName: true } } } },
  games: { select: { team1Score: true, team2Score: true }, orderBy: { gameOrder: "asc" } },
} as const;

/** A Match's result as it's recorded, e.g. "Sam & Jordan beat Riley & Casey 11–7". */
export function matchResult(match: Prisma.MatchGetPayload<{ select: typeof MATCH_RESULT_SELECT }>): string {
  const namesOf = (n: number) =>
    match.participants.filter((p) => p.team === n).map((p) => p.player.displayName).sort();
  return resultText(namesOf(1), namesOf(2), match.games);
}

/** A Player of a proposed result: an existing one's Nickname, or a new name marked "(new)". */
const proposedName = (p: { player: { displayName: string } | null; newName: string | null }) =>
  p.player?.displayName ?? `${p.newName ?? "Unknown"} (new)`;

type DisputeRow = Prisma.DisputeGetPayload<{ select: typeof DISPUTE_SELECT }>;

export interface OpenDispute {
  id: string;
  raisedAt: Date;
  raisedBy: string;
  /** The proposed result, e.g. "Sam & Jordan beat Riley & Casey (new) 11–7". */
  proposed: string;
  note: string | null;
}

export function toOpenDispute(row: DisputeRow): OpenDispute {
  const team = (n: number) =>
    row.players
      .filter((p) => p.team === n)
      .map(proposedName)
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

/** An open Dispute as a Match's page shows it (#136): also who raised it, and its two Teams. */
export interface DisputeOnMatch extends OpenDispute {
  raisedByUserId: string;
  /** The proposed result: its Team 1, then its Team 2. */
  teams: [ProposedTeam, ProposedTeam];
}

export const DISPUTE_ON_MATCH_SELECT = {
  ...DISPUTE_SELECT,
  raisedByUserId: true,
  players: { select: { team: true, playerId: true, newName: true, player: { select: { displayName: true } } } },
} as const;

/** The open Dispute on a Match, if there is one, read fresh. */
export async function getOpenDispute(matchId: string): Promise<DisputeOnMatch | null> {
  const row = await prisma.dispute.findFirst({ where: { matchId, status: "open" }, select: DISPUTE_ON_MATCH_SELECT });
  return row && toDisputeOnMatch(row);
}

/** A Dispute read with DISPUTE_ON_MATCH_SELECT, with its two proposed Teams. */
export function toDisputeOnMatch(row: Prisma.DisputeGetPayload<{ select: typeof DISPUTE_ON_MATCH_SELECT }>): DisputeOnMatch {
  const proposedTeam = (team: number, points: number): ProposedTeam => ({
    points,
    players: row.players
      .filter((p) => p.team === team)
      .map((p) => ({ playerId: p.playerId, name: proposedName(p) })),
  });
  return { ...toOpenDispute(row), raisedByUserId: row.raisedByUserId, teams: [proposedTeam(1, row.team1Score), proposedTeam(2, row.team2Score)] };
}

/** An open Dispute as an Admin settles it (#48). */
export interface DisputeToSettle extends OpenDispute {
  /** Daily reminders sent to Admins so far (#52). */
  remindersSent: number;
  match: {
    /** The Match's Club, whose Admins settle it (#82). */
    clubId: string;
    club: string;
    event: string | null;
    recordedAt: Date;
    recordedBy: string;
    /** The result as it's recorded now. */
    result: string;
    players: { id: string; name: string }[];
  };
  /** The proposal, to adjust: Team 1's two Players, then Team 2's. */
  proposal: {
    /** `id` is null for a new name, and for a Player deleted since. */
    players: { id: string | null; name: string; isNew: boolean }[];
    scores: [number, number];
  };
}

/** Every open Dispute on a Match that still counts, the oldest first; `where` narrows it. */
export async function listOpenDisputes(
  where: Prisma.DisputeWhereInput = {},
  clubId?: string,
): Promise<DisputeToSettle[]> {
  const rows = await prisma.dispute.findMany({
    where: { status: "open", match: clubId ? { voidedAt: null, clubId } : { voidedAt: null }, ...where },
    orderBy: { raisedAt: "asc" },
    select: {
      ...DISPUTE_SELECT,
      remindersSent: true,
      players: {
        select: { team: true, newName: true, player: { select: { id: true, displayName: true, deletedAt: true } } },
      },
      match: {
        select: {
          clubId: true,
          club: { select: { name: true } },
          tag: true,
          createdAt: true,
          enteredBy: { select: { displayName: true } },
          ...MATCH_RESULT_SELECT,
        },
      },
    },
  });
  return rows.map((row) => {
    const { match } = row;
    const proposed = row.players
      .map((p) => ({
        team: p.team,
        id: p.player && !p.player.deletedAt ? p.player.id : null,
        name: p.player?.displayName ?? p.newName ?? "Unknown",
        isNew: p.newName !== null,
      }))
      .sort((a, b) => a.team - b.team || a.name.localeCompare(b.name));
    return {
      ...toOpenDispute(row),
      remindersSent: row.remindersSent,
      match: {
        clubId: match.clubId,
        club: match.club.name,
        event: match.tag,
        recordedAt: match.createdAt,
        recordedBy: match.enteredBy.displayName,
        result: matchResult(match),
        players: match.participants.map((p) => ({ id: p.player.id, name: p.player.displayName })),
      },
      proposal: {
        players: proposed.map(({ id, name, isNew }) => ({ id, name, isNew })),
        scores: [row.team1Score, row.team2Score],
      },
    };
  });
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
