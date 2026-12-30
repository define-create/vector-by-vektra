/**
 * Player service: new Players, Unclaimed Players and Player stats.
 */

import { type PrismaClient } from "@/app/generated/prisma/client";
import { INITIAL_RATING } from "@/lib/rating-engine/replay";
import { currentMemberOf } from "@/lib/clubs";

/** A new Unclaimed Player's data, as a Member of the Club. */
export const unclaimedPlayerData = (displayName: string, clubId: string) => ({
  displayName,
  userId: null,
  claimed: false,
  trustTier: "unverified" as const,
  rating: INITIAL_RATING,
  clubMemberships: { create: { clubId } },
});

/**
 * An Account's own new Player's data, Claimed from the start, as a Member of
 * the Club; with no Club, in none yet (#83).
 */
export const ownPlayerData = (
  account: { userId: string; displayName: string; emailVerified: boolean },
  clubId: string | null,
) => ({
  userId: account.userId,
  displayName: account.displayName,
  claimed: true,
  claimedAt: new Date(),
  trustTier: account.emailVerified ? ("verified_email" as const) : ("unverified" as const),
  rating: INITIAL_RATING,
  ...(clubId === null ? {} : { clubMemberships: { create: { clubId } } }),
});

/**
 * Compute win percentage for a player across all non-voided matches.
 * Returns null if the player has fewer than 3 matches.
 */
export async function computeWinPct(
  playerId: string,
  prisma: PrismaClient,
): Promise<number | null> {
  const participations = await prisma.matchParticipant.findMany({
    where: {
      playerId,
      match: { voidedAt: null },
    },
    select: {
      team: true,
      match: { select: { games: { select: { team1Score: true, team2Score: true } } } },
    },
  });

  if (participations.length < 3) return null;

  let wins = 0;
  for (const p of participations) {
    let t1Wins = 0;
    let t2Wins = 0;
    for (const g of p.match.games) {
      if (g.team1Score > g.team2Score) t1Wins++;
      else if (g.team2Score > g.team1Score) t2Wins++;
    }
    if (p.team === 1 ? t1Wins > t2Wins : t2Wins > t1Wins) wins++;
  }

  return wins / participations.length;
}

/** A typed name fits more than one of the Club's Unclaimed Players: the Recorder chooses (#80). */
export class WhichPlayer extends Error {
  constructor(readonly name: string) {
    super(`Which ${name}? More than one Player in this Club has that name: choose one`);
  }
}

/**
 * The Club's Unclaimed Player with this name, ignoring case, or a new one who
 * is a Member of the Club (#80). Throws WhichPlayer when the Club has several.
 *
 * An Unclaimed Player has userId = null and claimed = false.
 */
export async function findOrCreateShadowPlayer(
  displayName: string,
  prisma: Pick<PrismaClient, "player">,
  clubId: string,
) {
  const normalised = displayName.trim().replace(/\s+/g, " ");

  const existing = await prisma.player.findMany({
    where: {
      displayName: { equals: normalised, mode: "insensitive" },
      userId: null,
      claimed: false,
      deletedAt: null,
      ...currentMemberOf(clubId),
    },
    orderBy: { createdAt: "asc" },
    take: 2,
  });
  if (existing.length > 1) throw new WhichPlayer(existing[0]!.displayName);
  if (existing.length === 1) return existing[0]!;

  return prisma.player.create({ data: unclaimedPlayerData(normalised, clubId) });
}

/** The Nickname an Account goes by: its Player's, or the name it gave before it had one. */
export async function nicknameOf(db: PrismaClient, userId: string): Promise<string | null> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { displayName: true, player: { select: { displayName: true, deletedAt: true } } },
  });
  const player = user?.player && !user.player.deletedAt ? user.player : null;
  return player?.displayName ?? user?.displayName ?? null;
}
