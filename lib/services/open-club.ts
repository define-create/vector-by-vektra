// The open Club (#78): each Account has one, where it records and what its
// screens show. It's remembered on the Account; none means the Founders Club.
// An Account can open the Clubs its Player is a Member of and those where it
// holds a role. The Vector Team can open every Club and acts as an Admin in
// whichever is open.

import type { PrismaClient } from "@/app/generated/prisma/client";
import { FOUNDERS_CLUB_ID } from "@/lib/clubs";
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
}

/** Whether the Account is on the Vector Team, set only in the database dashboard. */
export function isVectorTeam(user: { vectorTeamSince?: Date | null } | null | undefined): boolean {
  return user?.vectorTeamSince != null;
}

/** The ids of the Clubs the Account is in: as a Member who hasn't left, or holding a role. */
async function memberClubIds(db: Db, userId: string): Promise<string[]> {
  const player = await db.player.findFirst({ where: { userId, deletedAt: null }, select: { id: true } });
  const [memberships, roles] = await Promise.all([
    player ? db.clubMember.findMany({ where: { playerId: player.id, leftAt: null }, select: { clubId: true } }) : [],
    db.clubRole.findMany({ where: { userId }, select: { clubId: true } }),
  ]);
  return [...new Set([...memberships, ...roles].map((r) => r.clubId))];
}

async function accountOf(db: Db, userId: string) {
  return db.user.findUnique({ where: { id: userId }, select: { openClubId: true, vectorTeamSince: true } });
}

/** The Clubs in the switcher, oldest first: every Club for the Vector Team. */
export async function clubsOf(db: Db, userId: string): Promise<ClubChoice[]> {
  const account = await accountOf(db, userId);
  const clubs = isVectorTeam(account)
    ? await db.club.findMany({ select: { id: true, name: true, createdAt: true } })
    : await db.club.findMany({
        where: { id: { in: await memberClubIds(db, userId) } },
        select: { id: true, name: true, createdAt: true },
      });
  return clubs
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    .map(({ id, name }) => ({ id, name }));
}

/** Whether the Account may open the Club. */
async function mayOpen(db: Db, userId: string, account: Awaited<ReturnType<typeof accountOf>>, clubId: string) {
  return isVectorTeam(account) || (await memberClubIds(db, userId)).includes(clubId);
}

/** The id of the Account's open Club: the one it chose while it's still in it, else one of its Clubs. */
export async function openClubIdOf(db: Db, userId: string): Promise<string> {
  const account = await accountOf(db, userId);
  const chosen = account?.openClubId;
  if (!chosen || chosen === FOUNDERS_CLUB_ID) return FOUNDERS_CLUB_ID;
  if (isVectorTeam(account)) return chosen;
  const ids = await memberClubIds(db, userId);
  if (ids.includes(chosen)) return chosen;
  return ids.length === 0 || ids.includes(FOUNDERS_CLUB_ID) ? FOUNDERS_CLUB_ID : ids[0]!;
}

/** The Account's open Club, with its name and time zone. */
export async function openClubOf(db: Db, userId: string): Promise<OpenClub> {
  const id = await openClubIdOf(db, userId);
  const club = await db.club.findUnique({ where: { id }, select: { name: true, timeZone: true } });
  return { id, name: club?.name ?? "", timeZone: club?.timeZone ?? CLUB_TIME_ZONE };
}

/** Opens a Club for the Account, if it may open it. */
export async function openClub(db: Db, userId: string, clubId: string): Promise<"opened" | "not_yours"> {
  const account = await accountOf(db, userId);
  if (!(await mayOpen(db, userId, account, clubId))) return "not_yours";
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
