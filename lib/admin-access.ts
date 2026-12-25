// Who may use the Admin screens and routes (#77): an Admin of the open Club
// (#78), read from the Club's roles each time, or the Vector Team, which acts
// as an Admin in whichever Club is open. Every Admin route and the Admin
// layout call this: proxy.ts only reads the session's role, which is a hint
// for showing the Admin link and can be a few minutes old.

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { actsAsAdminOf, openClubIdOf } from "@/lib/services/open-club";

/** The signed-in Account and its open Club, when it acts as an Admin there; otherwise null. */
export async function signedInAdmin(): Promise<{ userId: string; clubId: string } | null> {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) return null;
  const clubId = await openClubIdOf(prisma, userId);
  return (await actsAsAdminOf(prisma, userId, clubId)) ? { userId, clubId } : null;
}
