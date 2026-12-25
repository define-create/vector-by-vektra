// Who may use the Admin screens and routes (#77): an Admin of the Club, read
// from the Club's roles each time. Every Admin route and the Admin layout call
// this: proxy.ts only reads the session's role, which is a hint for showing
// the Admin link and can be a few minutes old.

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isAdminOf } from "@/lib/services/club-roles";

/** The signed-in Account's id when it's an Admin of the Club, or null. */
export async function signedInAdminOf(clubId: string): Promise<string | null> {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) return null;
  return (await isAdminOf(prisma, userId, clubId)) ? userId : null;
}
