// A closed Club is read-only (#85): whether one is. Routes answer a change
// in one with closedClubReply, in lib/replies.

import type { PrismaClient } from "@/app/generated/prisma/client";
import { refusal } from "@/lib/refusal";

/** What a closed Club says when something would change in it (#85). */
export const CLOSED_CLUB_MESSAGE = "This Club is closed: its history stays, but nothing new can be recorded or changed.";

/** The refusal of a change in a closed Club. */
export const CLOSED_CLUB_REFUSAL = refusal(409, { error: "club_closed", message: CLOSED_CLUB_MESSAGE });

/** Whether the Club is closed. */
export async function isClubClosed(db: Pick<PrismaClient, "club">, clubId: string): Promise<boolean> {
  const club = await db.club.findUnique({ where: { id: clubId }, select: { closedAt: true } });
  return club?.closedAt != null;
}
