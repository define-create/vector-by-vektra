/**
 * Club roles (#77, ADR 0001): Admin and Scorekeeper belong to a Club. An Admin
 * runs the Club; a Scorekeeper may record Matches they didn't play in, as an
 * Admin may. Every permission check reads them here, from the database each
 * time, so giving or removing a role works straight away. Until the open Club
 * exists, callers ask about the Founders Club.
 *
 * An Admin of a Club gives and removes both roles in that Club only. An Admin
 * needn't be a Member (someone who runs the venue and doesn't play), a Guest
 * can hold neither role, and the last Admin of a Club can't be removed or step
 * down. An Admin isn't also a Scorekeeper: they already record any Match.
 *
 * The account-wide columns (User.role, User.scorekeeperSince) stand for the
 * Founders Club. They're still written in step, so code from before this
 * release works after a rollback, but nothing reads them; they're removed in a
 * later release (ADR 0002).
 */

import type { ClubRoleKind, Prisma, PrismaClient } from "@/app/generated/prisma/client";
import { FOUNDERS_CLUB_ID } from "@/lib/clubs";
import { isGuest } from "@/lib/guests";
import { writeAuditEvent } from "@/lib/services/audit";

export type { ClubRoleKind };

type Reader = Pick<PrismaClient, "clubRole">;

/** Whether the Account is an Admin of the Club. */
export async function isAdminOf(db: Reader, userId: string, clubId: string): Promise<boolean> {
  return (await db.clubRole.count({ where: { clubId, userId, role: "admin" } })) > 0;
}

/** Admins and Scorekeepers of the Club may record Matches they didn't play in. */
export async function canRecordForOthers(db: Reader, userId: string, clubId: string): Promise<boolean> {
  return (await db.clubRole.count({ where: { clubId, userId, role: { in: ["admin", "scorekeeper"] } } })) > 0;
}

/** Which of these Accounts hold which roles in the Club. */
export async function heldRoles(
  db: Reader,
  clubId: string,
  userIds: string[],
): Promise<{ userId: string; role: ClubRoleKind }[]> {
  return db.clubRole.findMany({ where: { clubId, userId: { in: userIds } }, select: { userId: true, role: true } });
}

/** Where to email the Club's Admins. */
export async function adminEmails(db: Reader, clubId: string): Promise<string[]> {
  const admins = await db.clubRole.findMany({
    where: { clubId, role: "admin" },
    include: { user: { select: { email: true, guestSince: true } } },
  });
  return admins.filter((a) => !isGuest(a.user)).map((a) => a.user.email);
}

// ---------------------------------------------------------------------------
// The lists
// ---------------------------------------------------------------------------

const COUNT_DAYS = 30;

export interface RoleHolder {
  id: string;
  displayName: string;
  handle: string;
  since: Date;
  /** The Admin who gave the role, if it was given in the app. */
  grantedBy: string | null;
}

export interface ScorekeeperHolder extends RoleHolder {
  /** Matches they recorded in the Club in the last 30 days, not counting Void ones. */
  recentMatches: number;
}

/** The Club's Admins and Scorekeepers, each by name. */
export async function listRoles(
  db: Pick<PrismaClient, "clubRole" | "match">,
  clubId: string,
  now: Date,
): Promise<{ admins: RoleHolder[]; scorekeepers: ScorekeeperHolder[] }> {
  const rows = await db.clubRole.findMany({
    where: { clubId },
    include: {
      user: { select: { displayName: true, handle: true } },
      grantedBy: { select: { displayName: true } },
    },
  });
  const holders = rows
    .map((r) => ({
      role: r.role,
      holder: {
        id: r.userId,
        displayName: r.user.displayName,
        handle: r.user.handle,
        since: r.since,
        grantedBy: r.grantedBy?.displayName ?? null,
      },
    }))
    .sort((a, b) => a.holder.displayName.localeCompare(b.holder.displayName) || a.holder.id.localeCompare(b.holder.id));

  const scorekeepers = holders.filter((h) => h.role === "scorekeeper").map((h) => h.holder);
  const counts = scorekeepers.length
    ? await db.match.groupBy({
        by: ["enteredByUserId"],
        where: {
          clubId,
          enteredByUserId: { in: scorekeepers.map((s) => s.id) },
          voidedAt: null,
          matchDate: { gte: new Date(now.getTime() - COUNT_DAYS * 24 * 60 * 60 * 1000) },
        },
        _count: { id: true },
      })
    : [];
  return {
    admins: holders.filter((h) => h.role === "admin").map((h) => h.holder),
    scorekeepers: scorekeepers.map((s) => ({
      ...s,
      recentMatches: counts.find((c) => c.enteredByUserId === s.id)?._count.id ?? 0,
    })),
  };
}

// ---------------------------------------------------------------------------
// Giving and removing
// ---------------------------------------------------------------------------

type Tx = Pick<Prisma.TransactionClient, "user" | "clubRole" | "auditEvent" | "$queryRaw">;

interface Change {
  clubId: string;
  userId: string;
  role: ClubRoleKind;
  /** The Admin making the change. */
  byUserId: string;
}

/**
 * Role changes in one Club happen one at a time, so two Admins removing each
 * other at the same moment can't leave it with none. Call inside a transaction.
 */
async function lockClub(tx: Tx, clubId: string) {
  await tx.$queryRaw`SELECT id FROM "Club" WHERE id = ${clubId} FOR UPDATE`;
}

export type GiveResult = "given" | "already" | "not_found" | "is_guest" | "is_admin";

/**
 * Gives the role and audits it. Giving it twice keeps the first grant. A
 * Scorekeeper made Admin stops being a Scorekeeper.
 */
export async function giveRole(tx: Tx, change: Change, now: Date): Promise<GiveResult> {
  const { clubId, userId, role, byUserId } = change;
  await lockClub(tx, clubId);
  const account = await tx.user.findUnique({ where: { id: userId }, select: { handle: true, guestSince: true } });
  if (!account) return "not_found";
  // A Guest has no email and lives on one phone: it can't hold a role (#60).
  if (isGuest(account)) return "is_guest";
  if (role === "scorekeeper" && (await isAdminOf(tx, userId, clubId))) return "is_admin";

  const held = await tx.clubRole.findUnique({ where: { clubId_userId_role: { clubId, userId, role } } });
  if (held) return "already";
  if (role === "admin") await dropRole(tx, { ...change, role: "scorekeeper" }, account.handle);
  await tx.clubRole.create({ data: { clubId, userId, role, grantedByUserId: byUserId, since: now } });

  if (clubId === FOUNDERS_CLUB_ID) {
    if (role === "admin") await tx.user.update({ where: { id: userId }, data: { role: "admin" } });
    else {
      await tx.user.updateMany({
        where: { id: userId, scorekeeperSince: null },
        data: { scorekeeperSince: now, scorekeeperGrantedByUserId: byUserId },
      });
    }
  }
  await audit(tx, role === "admin" ? "grant_admin" : "grant_scorekeeper", change, account.handle);
  return "given";
}

export type RemoveResult = "removed" | "already" | "last_admin";

/** Removes the role and audits it. Matches already recorded are kept. */
export async function removeRole(tx: Tx, change: Change): Promise<RemoveResult> {
  const { clubId, userId, role } = change;
  await lockClub(tx, clubId);
  const held = await tx.clubRole.findUnique({ where: { clubId_userId_role: { clubId, userId, role } } });
  if (!held) return "already";
  if (role === "admin" && (await tx.clubRole.count({ where: { clubId, role: "admin" } })) <= 1) return "last_admin";
  const account = await tx.user.findUnique({ where: { id: userId }, select: { handle: true } });
  await dropRole(tx, change, account?.handle ?? null);
  return "removed";
}

/** Deletes the role if it's held, writes the column in step, and audits it. */
async function dropRole(tx: Tx, change: Change, handle: string | null) {
  const { clubId, userId, role } = change;
  const { count } = await tx.clubRole.deleteMany({ where: { clubId, userId, role } });
  if (count === 0) return;

  if (clubId === FOUNDERS_CLUB_ID) {
    if (role === "admin") await tx.user.update({ where: { id: userId }, data: { role: "user" } });
    else {
      await tx.user.update({ where: { id: userId }, data: { scorekeeperSince: null, scorekeeperGrantedByUserId: null } });
    }
  }
  await audit(tx, role === "admin" ? "remove_admin" : "remove_scorekeeper", change, handle);
}

const audit = (
  tx: Tx,
  actionType: "grant_admin" | "remove_admin" | "grant_scorekeeper" | "remove_scorekeeper",
  change: Change,
  handle: string | null,
) =>
  writeAuditEvent(
    {
      entityType: "Account",
      entityId: change.userId,
      actionType,
      adminUserId: change.byUserId,
      metadata: { handle, clubId: change.clubId },
      clubId: change.clubId,
    },
    tx,
  );
