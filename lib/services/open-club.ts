// The open Club (#78): each Account has one, where it records and what its
// screens show. It's remembered on the Account; none means the Founders Club.
// An Account can open the Clubs its Player is a Member of and those where it
// holds a role. The Vector Team can open every Club and acts as an Admin in
// whichever is open. An Account in no Club has none open (NO_CLUB) until its
// first Match starts one (#83): it never sees the Founders Club.

import type { PrismaClient } from "@/app/generated/prisma/client";
import { FOUNDERS_CLUB_ID, NO_CLUB } from "@/lib/clubs";
import { canRecordForOthers } from "@/lib/services/club-roles";
import { CLUB_TIME_ZONE } from "@/lib/time/club-day";

type Db = Pick<PrismaClient, "user" | "player" | "club" | "clubMember" | "clubRole">;

export interface ClubChoice {
  id: string;
  name: string;
}

export interface OpenClub extends ClubChoice {
  /** IANA, e.g. America/New_York: where the Club's days start. */
  timeZone: string;
  /** A closed Club is read-only: nothing new is recorded or changed in it (#85). */
  closed: boolean;
}

/** A deleted Club (#85), or one merged into another (#86), is gone from every screen, for the Vector Team too. */
const NOT_GONE = { deletedAt: null, mergedIntoId: null };
const gone = (club: { deletedAt: Date | null; mergedIntoId: string | null } | null) =>
  !club || club.deletedAt != null || club.mergedIntoId != null;

/** Whether the Account is on the Vector Team, set only in the database dashboard. */
export function isVectorTeam(user: { vectorTeamSince?: Date | null } | null | undefined): boolean {
  return user?.vectorTeamSince != null;
}

/** The Account, with the Clubs it's in, in one read. */
async function accountOf(db: Db, userId: string) {
  return db.user.findUnique({
    where: { id: userId },
    select: {
      openClubId: true,
      vectorTeamSince: true,
      player: { select: { deletedAt: true, clubMemberships: { where: { leftAt: null }, select: { clubId: true } } } },
      clubRoles: { select: { clubId: true } },
    },
  });
}

type Account = Awaited<ReturnType<typeof accountOf>>;

/** The ids of the Clubs the Account is in: as a Member who hasn't left, or holding a role. */
function memberClubIds(account: Account): string[] {
  const player = account?.player && !account.player.deletedAt ? account.player : null;
  return [...new Set([...(player?.clubMemberships ?? []), ...(account?.clubRoles ?? [])].map((r) => r.clubId))];
}

/** The Clubs in the switcher, oldest first: every Club for the Vector Team. */
export async function clubsOf(db: Db, userId: string): Promise<ClubChoice[]> {
  const account = await accountOf(db, userId);
  const clubs = isVectorTeam(account)
    ? await db.club.findMany({ where: NOT_GONE, select: { id: true, name: true, createdAt: true } })
    : await db.club.findMany({
        where: { id: { in: memberClubIds(account) }, ...NOT_GONE },
        select: { id: true, name: true, createdAt: true },
      });
  return clubs
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    .map(({ id, name }) => ({ id, name }));
}

/** Whether the Account may open the Club. A deleted Club's memberships and roles have ended (#85). */
function mayOpen(account: Account, clubId: string) {
  return isVectorTeam(account) || memberClubIds(account).includes(clubId);
}

/**
 * The id of the Account's open Club: the one it chose while it's still in
 * it, else the Founders Club if it's in that, else another of its Clubs. An
 * Account in no Club gets NO_CLUB (#83). The Vector Team gets what it chose.
 */
export async function openClubIdOf(db: Db, userId: string): Promise<string> {
  const account = await accountOf(db, userId);
  const chosen = account?.openClubId ?? FOUNDERS_CLUB_ID;
  if (isVectorTeam(account)) return chosen;
  const ids = memberClubIds(account);
  if (ids.includes(chosen)) return chosen;
  if (ids.includes(FOUNDERS_CLUB_ID)) return FOUNDERS_CLUB_ID;
  return ids[0] ?? NO_CLUB;
}

/** The Account's open Club, with its name and time zone; no name for NO_CLUB. */
export async function openClubOf(db: Db, userId: string): Promise<OpenClub> {
  const id = await openClubIdOf(db, userId);
  const club =
    id === NO_CLUB ? null : await db.club.findUnique({ where: { id }, select: { name: true, timeZone: true, closedAt: true } });
  return { id, name: club?.name ?? "", timeZone: club?.timeZone ?? CLUB_TIME_ZONE, closed: club?.closedAt != null };
}

/** Whether the Account may see the Club's Matches: it's in the Club, or on the Vector Team. */
export async function seesClub(db: Db, userId: string, clubId: string): Promise<boolean> {
  const account = await accountOf(db, userId);
  if (!mayOpen(account, clubId)) return false;
  // A deleted or merged Club's memberships and roles have ended; the Vector Team doesn't see it either (#85, #86).
  if (!isVectorTeam(account)) return true;
  return !gone(await db.club.findUnique({ where: { id: clubId }, select: { deletedAt: true, mergedIntoId: true } }));
}

/** Opens a Club for the Account, if it may open it. */
export async function openClub(db: Db, userId: string, clubId: string): Promise<"opened" | "not_yours"> {
  const account = await accountOf(db, userId);
  if (!mayOpen(account, clubId)) return "not_yours";
  // The Vector Team may open any Club, but not a deleted or merged one (#85, #86).
  if (isVectorTeam(account)) {
    if (gone(await db.club.findUnique({ where: { id: clubId }, select: { deletedAt: true, mergedIntoId: true } }))) {
      return "not_yours";
    }
  }
  await db.user.update({ where: { id: userId }, data: { openClubId: clubId } });
  return "opened";
}

/** An Admin of the Club, or the Vector Team, which acts as an Admin in every Club. */
export async function actsAsAdminOf(db: Pick<PrismaClient, "user" | "clubRole">, userId: string, clubId: string) {
  if ((await db.clubRole.count({ where: { clubId, userId, role: "admin" } })) > 0) return true;
  return isVectorTeam(await db.user.findUnique({ where: { id: userId }, select: { vectorTeamSince: true } }));
}

/** Admins and Scorekeepers of the Club, and the Vector Team, may record Matches they didn't play in. */
export async function mayRecordForOthers(db: Pick<PrismaClient, "user" | "clubRole">, userId: string, clubId: string) {
  return (await canRecordForOthers(db, userId, clubId)) || (await actsAsAdminOf(db, userId, clubId));
}
