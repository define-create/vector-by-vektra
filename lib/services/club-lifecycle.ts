/**
 * How Members and Clubs end (#85).
 *
 * - **Leaving and removal** end a membership: the Player's Matches stay, and
 *   they still appear by name in the Club's history. Their Account's roles in
 *   the Club end too, so the Club leaves their switcher. They come back only
 *   with the current join link. The last Admin can't leave or be removed.
 * - **Closing** makes a Club read-only: nothing new is recorded or changed in
 *   it. Closed Clubs still count towards the Club limit. Only the database
 *   dashboard reopens one.
 * - **The Founders Club** is never closed or deleted here: it's the one Club
 *   from before Clubs.
 * - **Deleting** takes a Club off every screen. An Admin deletes one with no
 *   Matches; only the Vector Team deletes one with Matches (for abuse), which
 *   voids them, and the caller then recalculates Ratings. The Club row is kept
 *   with when it was deleted, so the audit log still makes sense.
 *
 * Each runs inside a transaction, one change to a Club at a time.
 */

import type { Prisma } from "@/app/generated/prisma/client";
import { FOUNDERS_CLUB_ID } from "@/lib/clubs";
import { writeAuditEvent } from "@/lib/services/audit";
import { removeRole } from "@/lib/services/club-roles";
import { settleWithMatch } from "@/lib/services/settle-dispute";

type Tx = Pick<
  Prisma.TransactionClient,
  "user" | "player" | "club" | "clubMember" | "clubRole" | "match" | "dispute" | "auditEvent" | "$queryRaw"
>;

async function lockClub(tx: Tx, clubId: string) {
  await tx.$queryRaw`SELECT id FROM "Club" WHERE id = ${clubId} FOR UPDATE`;
}

/** Whether the Account is the Club's only Admin. */
async function isLastAdmin(tx: Tx, clubId: string, userId: string | null) {
  if (!userId) return false;
  const admins = await tx.clubRole.findMany({ where: { clubId, role: "admin" }, select: { userId: true } });
  return admins.length === 1 && admins[0].userId === userId;
}

/** Ends the Account's roles in the Club, each audited as it's removed. */
async function endRoles(tx: Tx, clubId: string, userId: string, byUserId: string) {
  const roles = await tx.clubRole.findMany({ where: { clubId, userId }, select: { role: true } });
  for (const { role } of roles) await removeRole(tx, { clubId, userId, role, byUserId });
}

// ---------------------------------------------------------------------------
// Leaving and removal
// ---------------------------------------------------------------------------

export type LeaveResult = "left" | "not_in_club" | "last_admin";

/** The Account leaves the Club: its Player's membership and its roles there end. */
export async function leaveClub(tx: Tx, clubId: string, userId: string, now: Date): Promise<LeaveResult> {
  await lockClub(tx, clubId);
  const account = await tx.user.findUnique({
    where: { id: userId },
    select: { handle: true, player: { select: { id: true, deletedAt: true } } },
  });
  const playerId = account?.player && !account.player.deletedAt ? account.player.id : null;
  const membership = playerId
    ? await tx.clubMember.findFirst({ where: { clubId, playerId, leftAt: null }, select: { id: true } })
    : null;
  const roles = await tx.clubRole.count({ where: { clubId, userId } });
  if (!membership && roles === 0) return "not_in_club";
  if (await isLastAdmin(tx, clubId, userId)) return "last_admin";

  if (membership) await tx.clubMember.update({ where: { id: membership.id }, data: { leftAt: now } });
  await endRoles(tx, clubId, userId, userId);
  await writeAuditEvent(
    {
      entityType: "Club",
      entityId: clubId,
      actionType: "leave_club",
      adminUserId: userId,
      metadata: { handle: account?.handle ?? null },
      clubId,
    },
    tx,
  );
  return "left";
}

export type RemoveMemberResult = "removed" | "not_member" | "last_admin";

/** An Admin removes a Member: their membership and their Account's roles in the Club end. */
export async function removeMember(
  tx: Tx,
  change: { clubId: string; playerId: string; byUserId: string },
  now: Date,
): Promise<RemoveMemberResult> {
  const { clubId, playerId, byUserId } = change;
  await lockClub(tx, clubId);
  const membership = await tx.clubMember.findFirst({
    where: { clubId, playerId, leftAt: null },
    select: { id: true },
  });
  if (!membership) return "not_member";
  const player = await tx.player.findUnique({ where: { id: playerId }, select: { displayName: true, userId: true } });
  if (await isLastAdmin(tx, clubId, player?.userId ?? null)) return "last_admin";

  await tx.clubMember.update({ where: { id: membership.id }, data: { leftAt: now } });
  if (player?.userId) await endRoles(tx, clubId, player.userId, byUserId);
  await writeAuditEvent(
    {
      entityType: "Player",
      entityId: playerId,
      actionType: "remove_member",
      adminUserId: byUserId,
      metadata: { displayName: player?.displayName ?? null },
      clubId,
    },
    tx,
  );
  return "removed";
}

// ---------------------------------------------------------------------------
// Closing and deleting
// ---------------------------------------------------------------------------

/**
 * What an Admin may do to the Club, for the Club screen: close it, unless it's
 * the Founders Club; delete it, too, when it has no Matches (Void ones aside),
 * or with Matches when they're on the Vector Team. closeClub and deleteClub
 * hold to the same rules.
 */
export function endingsAllowed(clubId: string, matches: number, vectorTeam: boolean) {
  const founders = clubId === FOUNDERS_CLUB_ID;
  return { mayClose: !founders, mayDelete: !founders && (matches === 0 || vectorTeam) };
}

/** Closes the Club, once. The Founders Club stays open. */
export async function closeClub(
  tx: Tx,
  clubId: string,
  byUserId: string,
  now: Date,
): Promise<"closed" | "already" | "founders"> {
  if (!endingsAllowed(clubId, 0, false).mayClose) return "founders";
  const { count } = await tx.club.updateMany({
    where: { id: clubId, closedAt: null, deletedAt: null },
    data: { closedAt: now },
  });
  if (count === 0) return "already";
  await writeAuditEvent(
    { entityType: "Club", entityId: clubId, actionType: "close_club", adminUserId: byUserId, clubId },
    tx,
  );
  return "closed";
}

export type DeleteResult =
  | { outcome: "deleted"; voided: number }
  | { outcome: "has_matches" | "founders" | "not_found" };

/**
 * Deletes the Club. With Matches, only for the Vector Team: they're voided
 * (an open Dispute on one is settled, as when an Admin voids it), and the
 * caller recalculates Ratings when `voided` isn't 0. Memberships and roles
 * end, and nobody has it open any more. The Founders Club is never deleted.
 */
export async function deleteClub(
  tx: Tx,
  change: { clubId: string; byUserId: string; vectorTeam: boolean },
  now: Date,
): Promise<DeleteResult> {
  const { clubId, byUserId, vectorTeam } = change;
  if (!endingsAllowed(clubId, 0, true).mayDelete) return { outcome: "founders" };
  await lockClub(tx, clubId);
  const club = await tx.club.findUnique({ where: { id: clubId }, select: { name: true, deletedAt: true } });
  if (!club || club.deletedAt) return { outcome: "not_found" };

  const live = await tx.match.findMany({ where: { clubId, voidedAt: null }, select: { id: true } });
  if (!endingsAllowed(clubId, live.length, vectorTeam).mayDelete) return { outcome: "has_matches" };

  for (const { id } of live) await settleWithMatch(tx, id, byUserId, null, clubId);
  if (live.length > 0) await tx.match.updateMany({ where: { clubId, voidedAt: null }, data: { voidedAt: now } });

  await tx.clubMember.updateMany({ where: { clubId, leftAt: null }, data: { leftAt: now } });
  await tx.clubRole.deleteMany({ where: { clubId } });
  await tx.user.updateMany({ where: { openClubId: clubId }, data: { openClubId: null } });
  await tx.club.update({ where: { id: clubId }, data: { deletedAt: now } });
  await writeAuditEvent(
    {
      entityType: "Club",
      entityId: clubId,
      actionType: "delete_club",
      adminUserId: byUserId,
      metadata: { name: club.name, matchesVoided: live.length },
      clubId,
    },
    tx,
  );
  return { outcome: "deleted", voided: live.length };
}
