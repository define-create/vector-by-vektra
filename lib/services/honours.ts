// Honours and the Badges shown with Players' names (#90).
//
// An Admin of a Club gives an Honour to a Member of that Club: a name, and
// optionally a short description. It shows next to the Player's name in that
// Club only, until an Admin takes it back. A Badge given with no Club (the
// Founders Honour, #91) shows in every Club. Admins can't give Achievements:
// those are earned by play.

import type { Prisma } from "@/app/generated/prisma/client";

type Db = Pick<Prisma.TransactionClient, "badge" | "givenBadge" | "clubMember" | "auditEvent">;

export const HONOUR_NAME_MAX = 40;
export const HONOUR_DESCRIPTION_MAX = 140;

export interface HonourGift {
  clubId: string;
  playerId: string;
  name: string;
  description: string | null;
  byUserId: string;
}

/** Gives the Honour, or "not_member" when the Player isn't a Member of the Club now. */
export async function giveHonour(db: Db, gift: HonourGift, now: Date): Promise<"given" | "not_member"> {
  const { clubId, playerId, name, description, byUserId } = gift;
  const member = await db.clubMember.findFirst({
    where: { clubId, playerId, leftAt: null, player: { deletedAt: null } },
  });
  if (!member) return "not_member";

  const badge = await db.badge.create({ data: { name, description, kind: "honour", createdAt: now } });
  await db.givenBadge.create({ data: { playerId, badgeId: badge.id, clubId, givenByUserId: byUserId, givenAt: now } });
  await db.auditEvent.create({
    data: {
      entityType: "Player", entityId: playerId, actionType: "give_honour", adminUserId: byUserId, clubId,
      metadata: { name },
    },
  });
  return "given";
}

/** Takes back an Honour given in the Club. False when there's none to take back there. */
export async function takeBackHonour(db: Db, id: string, clubId: string, byUserId: string, now: Date): Promise<boolean> {
  const given = await db.givenBadge.findFirst({
    where: { id, clubId, takenBackAt: null, badge: { kind: "honour" } },
    include: { badge: true },
  });
  if (!given) return false;
  await db.givenBadge.update({ where: { id }, data: { takenBackAt: now, takenBackByUserId: byUserId } });
  await db.auditEvent.create({
    data: {
      entityType: "Player", entityId: given.playerId, actionType: "take_back_honour", adminUserId: byUserId, clubId,
      metadata: { name: given.badge.name },
    },
  });
  return true;
}

export interface GivenHonour {
  id: string;
  playerId: string;
  playerName: string;
  name: string;
  description: string | null;
  givenAt: string;
}

/** The Honours given in the Club and not taken back, newest first, for its Admins. */
export async function honoursIn(
  db: Pick<Prisma.TransactionClient, "givenBadge">,
  clubId: string,
): Promise<GivenHonour[]> {
  const given = await db.givenBadge.findMany({
    where: { clubId, takenBackAt: null, badge: { kind: "honour" } },
    include: { badge: true, player: true },
    orderBy: { givenAt: "desc" },
  });
  return given.map((g) => ({
    id: g.id,
    playerId: g.playerId,
    playerName: g.player.displayName,
    name: g.badge.name,
    description: g.badge.description,
    givenAt: g.givenAt.toISOString(),
  }));
}

/**
 * The names of the Badges each Player shows in the Club: given there, or with
 * no Club, and not taken back. Oldest first, so a Player's Badges keep their order.
 */
export async function badgesShownIn(
  db: Pick<Prisma.TransactionClient, "givenBadge">,
  clubId: string,
  playerIds: string[],
): Promise<Map<string, string[]>> {
  const shown = new Map<string, string[]>();
  if (playerIds.length === 0) return shown;
  const where = { playerId: { in: playerIds }, takenBackAt: null };
  const given = [
    ...(await db.givenBadge.findMany({ where: { ...where, clubId: null }, include: { badge: true } })),
    ...(await db.givenBadge.findMany({ where: { ...where, clubId }, include: { badge: true } })),
  ].sort((a, b) => a.givenAt.getTime() - b.givenAt.getTime());
  for (const g of given) shown.set(g.playerId, [...(shown.get(g.playerId) ?? []), g.badge.name]);
  return shown;
}
