// Clubs (#58). Until Club mode (part 6 of #53), everything happens in the
// Founders Club: today's data, with a fixed id that the database defaults use.

export const FOUNDERS_CLUB_ID = "founders-club";

/**
 * Spread into a new Player's data so they're created as a Member of the
 * Founders Club: `prisma.player.create({ data: { ...fields, ...joinFoundersClub } })`.
 */
export const joinFoundersClub = {
  clubMemberships: { create: { clubId: FOUNDERS_CLUB_ID } },
} as const;
