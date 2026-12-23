import { prisma } from "@/lib/db";

export const DEMO_PREVIEW_MATCH_THRESHOLD = 5;

export interface NewPlayerState {
  /** Fewer than DEMO_PREVIEW_MATCH_THRESHOLD Matches that aren't Void, or no Player yet. */
  isNew: boolean;
  hasPlayer: boolean;
  matchCount: number;
}

/**
 * Whether this Account is a new Player, who sees labelled examples and the
 * Club on their own screens instead of empty ones (#71). An Account with no
 * Player yet counts as new. It stops at DEMO_PREVIEW_MATCH_THRESHOLD Matches
 * that aren't Void. There is no manual dismiss.
 */
export async function getNewPlayerState(userId: string): Promise<NewPlayerState> {
  const player = await prisma.player.findFirst({
    where: { userId, deletedAt: null },
    select: {
      id: true,
      _count: {
        select: {
          matchParticipants: { where: { match: { voidedAt: null } } },
        },
      },
    },
  });

  if (!player) return { isNew: true, hasPlayer: false, matchCount: 0 };
  const matchCount = player._count.matchParticipants;
  return { isNew: matchCount < DEMO_PREVIEW_MATCH_THRESHOLD, hasPlayer: true, matchCount };
}

/** Whether the labelled examples are shown: see getNewPlayerState. */
export async function shouldShowPreview(userId: string): Promise<boolean> {
  return (await getNewPlayerState(userId)).isNew;
}
