// Who is in a Club now, and whether the Club is still there.

import type { Prisma } from "@/app/generated/prisma/client";
import { CLUB_GONE_SELECT, isClubGone } from "@/lib/clubs";

/** Whether the Player is a current Member of the Club, and hasn't been deleted. */
export async function isCurrentMember(
  db: Pick<Prisma.TransactionClient, "clubMember">,
  clubId: string,
  playerId: string,
): Promise<boolean> {
  const member = await db.clubMember.findFirst({
    where: { clubId, playerId, leftAt: null, player: { deletedAt: null } },
    select: { id: true },
  });
  return member !== null;
}

/** Whether the Club is deleted, merged into another, or was never there. */
export async function clubIsGone(db: Pick<Prisma.TransactionClient, "club">, clubId: string): Promise<boolean> {
  return isClubGone(await db.club.findUnique({ where: { id: clubId }, select: CLUB_GONE_SELECT }));
}
