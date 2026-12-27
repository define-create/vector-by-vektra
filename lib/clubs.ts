// Clubs (#58). The Founders Club holds the data from before Clubs, with a
// fixed id that the database defaults use.

export const FOUNDERS_CLUB_ID = "founders-club";

/**
 * The open Club of an Account in no Club yet (#83): no Club has this id, so
 * every screen is empty, and its first Match starts its own Club.
 */
export const NO_CLUB = "no-club";

/**
 * A Club that's gone from every screen: deleted (#85), or absorbed into
 * another by a Club merge (#86). As a Prisma filter, and as a check on a row.
 */
export const CLUB_NOT_GONE = { deletedAt: null, mergedIntoId: null };
export const isClubGone = (club: { deletedAt?: Date | null; mergedIntoId?: string | null } | null): boolean =>
  !club || club.deletedAt != null || club.mergedIntoId != null;

/** What isClubGone reads, to select. */
export const CLUB_GONE_SELECT = { deletedAt: true, mergedIntoId: true } as const;

/** As a Player filter: a current Member of the Club, who hasn't left or been removed. */
export const currentMemberOf = (clubId: string) => ({ clubMemberships: { some: { clubId, leftAt: null } } });

/** A started Club's name (#83): "Ed's games" for a first Club; "Ed's games 2" for the next. */
export function clubNameFor(displayName: string, nth = 1): string {
  return nth > 1 ? `${displayName}'s games ${nth}` : `${displayName}'s games`;
}

/** Why an Account in no Club can't set up Events or Rosters yet (#83). */
export const NO_CLUB_YET = "Record your first Match to start your Club.";

/**
 * Spread into a new Player's data so they're created as a Member of the
 * Founders Club: `prisma.player.create({ data: { ...fields, ...joinFoundersClub } })`.
 */
export const joinFoundersClub = {
  clubMemberships: { create: { clubId: FOUNDERS_CLUB_ID } },
} as const;
