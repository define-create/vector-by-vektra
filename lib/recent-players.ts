// Recent-player chips on the Match screen — who to suggest, in which order.
// Kept pure (no Prisma) so the ordering can be unit-tested.

export const RECENT_PLAYERS_LIMIT = 10;

export interface RecentPlayer {
  id: string;
  displayName: string;
  rating: number;
  claimed: boolean;
  matchCount: number;
}

export interface RecentMatch {
  participants: { id: string; team: number; player: RecentPlayer }[];
}

const byParticipantId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * Distinct players from `matches` (newest first), most recent first.
 *
 * Within one match the order mirrors the chip fill order, so tapping chips
 * left to right recreates the last line-up: in a match you played, your
 * partner then the two opponents; in a match you entered for others, Team 1
 * then Team 2. Players on the same team are ordered by participant id so the
 * strip doesn't shuffle between loads. Your own player is never included; pass
 * null if you have none.
 */
export function orderRecentPlayers(
  matches: RecentMatch[],
  myPlayerId: string | null,
  limit = RECENT_PLAYERS_LIMIT,
): RecentPlayer[] {
  const seen = new Set<string>();
  const result: RecentPlayer[] = [];

  for (const match of matches) {
    const mine = match.participants.find((p) => p.player.id === myPlayerId);
    const firstTeam = mine?.team ?? 1;
    const ordered = [
      ...match.participants.filter((p) => p.team === firstTeam).sort(byParticipantId),
      ...match.participants.filter((p) => p.team !== firstTeam).sort(byParticipantId),
    ];

    for (const { player } of ordered) {
      if (player.id === myPlayerId || seen.has(player.id)) continue;
      seen.add(player.id);
      result.push(player);
      if (result.length >= limit) return result;
    }
  }

  return result;
}
