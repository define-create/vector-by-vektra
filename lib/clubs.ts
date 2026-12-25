// Clubs (#58). The Founders Club holds the data from before Clubs, with a
// fixed id that the database defaults use.

export const FOUNDERS_CLUB_ID = "founders-club";

/**
 * The open Club of an Account in no Club yet (#83): no Club has this id, so
 * every screen is empty, and its first Match starts its own Club.
 */
export const NO_CLUB = "no-club";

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
