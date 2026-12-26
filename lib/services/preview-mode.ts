import { prisma } from "@/lib/db";

/** A Player stops being a New Player, and their Rating shows, at this many Matches. */
export const NEW_PLAYER_MATCHES = 5;

export interface NewPlayerState {
  /** Fewer than NEW_PLAYER_MATCHES Matches that aren't Void, or no Player yet. */
  isNew: boolean;
  hasPlayer: boolean;
  /** Their Player; null with no Player yet. */
  playerId: string | null;
  matchCount: number;
  /** How many more Matches until their Rating shows (#95): 0 once it does. */
  matchesToRating: number;
  /** The Player's name, for Home's welcome and the examples; null with no Player yet. */
  displayName: string | null;
}

/**
 * Whether this Account is a New Player, the single source for Home, the
 * slides and the screens that show examples (#71, #95). An Account with no
 * Player yet counts as new. It stops at NEW_PLAYER_MATCHES Matches
 * that aren't Void, counted in every Club. There is no manual dismiss.
 */
export async function getNewPlayerState(userId: string): Promise<NewPlayerState> {
  const player = await prisma.player.findFirst({
    where: { userId, deletedAt: null },
    select: {
      id: true,
      displayName: true,
      _count: {
        select: {
          matchParticipants: { where: { match: { voidedAt: null } } },
        },
      },
    },
  });

  if (!player) {
    return {
      isNew: true,
      hasPlayer: false,
      playerId: null,
      matchCount: 0,
      matchesToRating: NEW_PLAYER_MATCHES,
      displayName: null,
    };
  }
  const matchCount = player._count.matchParticipants;
  return {
    isNew: matchCount < NEW_PLAYER_MATCHES,
    hasPlayer: true,
    playerId: player.id,
    matchCount,
    matchesToRating: Math.max(0, NEW_PLAYER_MATCHES - matchCount),
    displayName: player.displayName ?? null,
  };
}
