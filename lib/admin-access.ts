// Who may use the Admin screens and routes (#77): an Admin of the open Club
// (#78), read from the Club's roles each time, or the Vector Team, which acts
// as an Admin in whichever Club is open. Every Admin route and the Admin
// layout call this: proxy.ts only reads the session's role, which is a hint
// for showing the Admin link and can be a few minutes old.

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { actsAsAdminOf, isVectorTeam, openClubIdOf } from "@/lib/services/open-club";

export interface SignedInAdmin {
  userId: string;
  /** The open Club: the Admin screens show and change only what's in it (#79). */
  clubId: string;
  vectorTeam: boolean;
}

/** The signed-in Account and its open Club, when it acts as an Admin there; otherwise null. */
export async function signedInAdmin(): Promise<SignedInAdmin | null> {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) return null;
  const clubId = await openClubIdOf(prisma, userId);
  if (!(await actsAsAdminOf(prisma, userId, clubId))) return null;
  const account = await prisma.user.findUnique({ where: { id: userId }, select: { vectorTeamSince: true } });
  return { userId, clubId, vectorTeam: isVectorTeam(account) };
}

/** Players who are, or were, Members of the Club. */
export const playersOfClub = (clubId: string) => ({ clubMemberships: { some: { clubId } } });

/** Whether the Match is in the Club. Admin actions answer "not found" for one that isn't (#79). */
export async function matchInClub(matchId: string, clubId: string): Promise<boolean> {
  return (await prisma.match.count({ where: { id: matchId, clubId } })) > 0;
}

/** Whether every one of the Players is, or was, a Member of the Club (#79). */
export async function playersInClub(playerIds: string[], clubId: string): Promise<boolean> {
  const ids = [...new Set(playerIds)];
  return (await prisma.player.count({ where: { id: { in: ids }, ...playersOfClub(clubId) } })) === ids.length;
}
