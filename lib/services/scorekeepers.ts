/**
 * Scorekeepers (#40, ADR 0001): Accounts an Admin has allowed to record Matches
 * they didn't play in. The permission is read from the database each time, not
 * from the sign-in, so giving or removing it works straight away.
 */

import type { Prisma, PrismaClient } from "@/app/generated/prisma/client";
import { writeAuditEvent } from "@/lib/services/audit";

const COUNT_DAYS = 30;

/** Admins and Scorekeepers may record Matches they didn't play in. */
export function canRecordForOthers(role: string, account: { scorekeeperSince: Date | null } | null): boolean {
  return role === "admin" || Boolean(account?.scorekeeperSince);
}

export interface Scorekeeper {
  id: string;
  displayName: string;
  handle: string;
  since: Date;
  /** The Admin who gave the permission. */
  grantedBy: string | null;
  /** Matches they recorded in the last 30 days, not counting Void ones. */
  recentMatches: number;
}

/** Every Scorekeeper, by name. */
export async function listScorekeepers(db: Pick<PrismaClient, "user" | "match">, now: Date): Promise<Scorekeeper[]> {
  const accounts = await db.user.findMany({
    where: { scorekeeperSince: { not: null } },
    select: {
      id: true,
      displayName: true,
      handle: true,
      scorekeeperSince: true,
      scorekeeperGrantedBy: { select: { displayName: true } },
    },
    orderBy: [{ displayName: "asc" }, { id: "asc" }],
  });
  if (accounts.length === 0) return [];

  const counts = await db.match.groupBy({
    by: ["enteredByUserId"],
    where: {
      enteredByUserId: { in: accounts.map((a) => a.id) },
      voidedAt: null,
      matchDate: { gte: new Date(now.getTime() - COUNT_DAYS * 24 * 60 * 60 * 1000) },
    },
    _count: { id: true },
  });
  return accounts.map((a) => ({
    id: a.id,
    displayName: a.displayName,
    handle: a.handle,
    since: a.scorekeeperSince!,
    grantedBy: a.scorekeeperGrantedBy?.displayName ?? null,
    recentMatches: counts.find((c) => c.enteredByUserId === a.id)?._count.id ?? 0,
  }));
}

type Tx = Pick<Prisma.TransactionClient, "user" | "auditEvent">;

/** Gives the permission and audits it. Giving it twice keeps the first grant. */
export async function grantScorekeeper(
  tx: Tx,
  userId: string,
  adminUserId: string,
  now: Date,
): Promise<"granted" | "already" | "not_found" | "is_admin"> {
  const account = await tx.user.findUnique({ where: { id: userId }, select: { role: true, handle: true } });
  if (!account) return "not_found";
  if (account.role === "admin") return "is_admin";

  // Two Admins can give it at the same moment: only one grant counts.
  const { count } = await tx.user.updateMany({
    where: { id: userId, scorekeeperSince: null },
    data: { scorekeeperSince: now, scorekeeperGrantedByUserId: adminUserId },
  });
  if (count === 0) return "already";
  await audit(tx, "grant_scorekeeper", userId, account.handle, adminUserId);
  return "granted";
}

/** Removes the permission and audits it. Matches already recorded are kept. */
export async function removeScorekeeper(tx: Tx, userId: string, adminUserId: string): Promise<"removed" | "already"> {
  const account = await tx.user.findUnique({ where: { id: userId }, select: { handle: true } });
  const { count } = await tx.user.updateMany({
    where: { id: userId, scorekeeperSince: { not: null } },
    data: { scorekeeperSince: null, scorekeeperGrantedByUserId: null },
  });
  if (!account || count === 0) return "already";
  await audit(tx, "remove_scorekeeper", userId, account.handle, adminUserId);
  return "removed";
}

const audit = (
  tx: Tx,
  actionType: "grant_scorekeeper" | "remove_scorekeeper",
  entityId: string,
  handle: string,
  adminUserId: string,
) => writeAuditEvent({ entityType: "Account", entityId, actionType, adminUserId, metadata: { handle } }, tx);
