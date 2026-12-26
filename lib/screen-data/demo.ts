// The demo's ScreenSource (#74): the same reads the real screens use, answered
// from the invented Club in lib/demo/demo-data.json. It never touches the
// database, and it has nothing to write with.
//
// Every date in the file moves forward by whole weeks, so the latest Match is
// always within the past week and weekdays stay as they were.

import demoFile from "@/lib/demo/demo-data.json";
import { DEMO_CLUB_ID, DEMO_RUN_ID, type DemoData, type DemoMatch, type DemoPlayer } from "@/lib/demo/generate";
import type { CommandFilter } from "@/lib/services/command";
import type {
  HomeParticipation,
  NamedMatchRow,
  ParticipationWithGames,
  PlayerRow,
  PlayerSearch,
  ProjectionMatch,
  ProjectionSnapshot,
  ScreenSource,
} from "./source";

/** Who the demo's Home belongs to: one of its invented Players. */
export const DEMO_VIEWER = "demo-viewer";

const WEEK = 7 * 24 * 60 * 60 * 1000;

export function demoData(): DemoData {
  return demoFile as DemoData;
}

/** How far the file's dates move so its latest Match falls within the week before now. */
function shiftFor(data: DemoData, now: Date): number {
  const last = Math.max(...data.matches.map((m) => Date.parse(m.matchDate)));
  return Math.max(0, Math.floor((now.getTime() - last) / WEEK)) * WEEK;
}

export function createDemoSource(data: DemoData = demoData(), now: Date = new Date()): ScreenSource {
  const shift = shiftFor(data, now);
  const at = (iso: string) => new Date(Date.parse(iso) + shift);

  const playerById = new Map(data.players.map((p) => [p.id, p]));
  const viewer = playerById.get(data.viewerId)!;
  const newestFirst = [...data.matches].sort(
    (a, b) => Date.parse(b.matchDate) - Date.parse(a.matchDate) || Date.parse(b.createdAt) - Date.parse(a.createdAt),
  );
  const snapshotsOf = (playerId: string) =>
    data.snapshots
      .filter((s) => s.playerId === playerId)
      .map((s) => ({ id: `${s.matchId}-${s.playerId}`, runId: DEMO_RUN_ID, ...s, matchDate: at(s.matchDate) }));
  const playsIn = (m: DemoMatch, playerId: string) => m.team1.includes(playerId) || m.team2.includes(playerId);
  const teamOf = (m: DemoMatch, playerId: string) => (m.team1.includes(playerId) ? 1 : 2);
  const matchCount = new Map<string, number>();
  for (const m of data.matches) for (const id of [...m.team1, ...m.team2]) matchCount.set(id, (matchCount.get(id) ?? 0) + 1);

  const playerRow = (p: DemoPlayer): PlayerRow => ({
    id: p.id,
    userId: p.id === viewer.id ? DEMO_VIEWER : null,
    displayName: p.displayName,
    claimed: true,
    claimedAt: at(p.createdAt),
    trustTier: "unverified",
    rating: p.rating,
    ratingConfidence: p.ratingConfidence,
    ratingVolatility: p.ratingVolatility,
    winPct: p.winPct,
    optOutPredictions: false,
    createdAt: at(p.createdAt),
    deletedAt: null,
  });

  const matchRow = (m: DemoMatch) => ({
    id: m.id,
    enteredByUserId: DEMO_VIEWER,
    matchDate: at(m.matchDate),
    tag: m.tag,
    lockedAt: null,
    voidedAt: null,
    flaggedAt: null,
    flagReason: null,
    fingerprint: null,
    replacesMatchId: null,
    dataSource: "manual" as const,
    createdAt: at(m.createdAt),
    clubId: DEMO_CLUB_ID,
  });
  const games = (m: DemoMatch) =>
    m.games.map((g, i) => ({ id: `${m.id}-g${i + 1}`, matchId: m.id, gameOrder: i + 1, ...g }));
  const sides = (m: DemoMatch) => [
    ...m.team1.map((playerId) => ({ playerId, team: 1 })),
    ...m.team2.map((playerId) => ({ playerId, team: 2 })),
  ];
  const participantRow = (m: DemoMatch, playerId: string, team: number) => ({
    id: `${m.id}-${playerId}`,
    matchId: m.id,
    playerId,
    team,
  });

  const namedMatch = (m: DemoMatch): NamedMatchRow => ({
    id: m.id,
    matchDate: at(m.matchDate),
    participants: sides(m).map((s) => ({ ...s, player: { displayName: playerById.get(s.playerId)!.displayName } })),
    games: m.games,
  });

  const inFilter = (m: DemoMatch, filter?: CommandFilter) => {
    const date = at(m.matchDate);
    if (filter?.from && date < filter.from) return false;
    if (filter?.to && date > filter.to) return false;
    if (filter?.tag && m.tag !== filter.tag) return false;
    return true;
  };

  const search = ({ query, unclaimedOnly }: PlayerSearch) =>
    unclaimedOnly
      ? []
      : data.players
          .filter((p) => p.displayName.toLowerCase().includes(query.toLowerCase()))
          .sort((a, b) => a.displayName.localeCompare(b.displayName))
          .slice(0, 10);
  const searchRow = (p: DemoPlayer) => {
    const last = newestFirst.find((m) => playsIn(m, p.id));
    return {
      id: p.id,
      displayName: p.displayName,
      rating: p.rating,
      claimed: true,
      optOutPredictions: false,
      _count: { matchParticipants: matchCount.get(p.id) ?? 0 },
      lastPlayed: last ? { at: at(last.matchDate), event: last.tag } : null,
      waitingMerge: false,
    };
  };

  const tagged = (playerId?: string) =>
    newestFirst
      .filter((m) => m.tag !== null && (!playerId || playsIn(m, playerId)))
      .map((m) => ({ tag: m.tag, matchDate: at(m.matchDate) }));

  return {
    clubName: async (clubId) => (clubId === DEMO_CLUB_ID ? data.club.name : null),

    taggedMatches: async (playerId) => tagged(playerId),
    taggedMatchesRecordedBy: async (userId) => (userId === DEMO_VIEWER ? tagged() : []),

    searchPlayers: async (s) => search(s).map(searchRow),
    searchPlayersWithStats: async (s) =>
      search(s).map((p) => {
        const row = searchRow(p);
        return {
          ...row,
          winPct: p.winPct,
          matchParticipants: row.lastPlayed ? [{ match: { matchDate: row.lastPlayed.at } }] : [],
        };
      }),
    playedWithAccount: async (userId, playerIds) => {
      if (userId !== DEMO_VIEWER) return new Set();
      const mine = data.matches.filter((m) => playsIn(m, viewer.id));
      return new Set(playerIds.filter((id) => mine.some((m) => playsIn(m, id))));
    },

    eventMatches: async (tag) => newestFirst.filter((m) => m.tag === tag).map(namedMatch),
    playerRatings: async (ids) =>
      ids.flatMap((id) => {
        const p = playerById.get(id);
        return p ? [{ id: p.id, displayName: p.displayName, rating: p.rating }] : [];
      }),
    recentClubMatches: async (clubId, take) =>
      clubId === DEMO_CLUB_ID ? newestFirst.slice(0, take).map(namedMatch) : [],
    latestClubEvent: async (clubId) => {
      const m = clubId === DEMO_CLUB_ID ? newestFirst.find((x) => x.tag !== null) : undefined;
      return m?.tag ? { tag: m.tag, matchDate: at(m.matchDate) } : null;
    },

    playerOfAccount: async (userId) => (userId === DEMO_VIEWER ? playerRow(viewer) : null),
    trajectoryMatches: async (playerId, window) => {
      const mine = newestFirst.filter(
        (m) => playsIn(m, playerId) && ("lastMatches" in window || at(m.matchDate) >= window.since),
      );
      const kept = "lastMatches" in window ? mine.slice(0, window.lastMatches) : mine;
      return kept.map(
        (m): ParticipationWithGames => ({
          ...participantRow(m, playerId, teamOf(m, playerId)),
          match: { ...matchRow(m), games: games(m) },
        }),
      );
    },
    ratingsAfter: async (playerId, matchIds) =>
      snapshotsOf(playerId)
        .filter((s) => matchIds.includes(s.matchId))
        .sort((a, b) => a.matchDate.getTime() - b.matchDate.getTime()),

    accountSummary: async (userId) =>
      userId === DEMO_VIEWER ? { emailVerifiedAt: null, displayName: viewer.displayName } : null,
    homeMatches: async (playerId, filter) =>
      newestFirst
        .filter((m) => playsIn(m, playerId) && inFilter(m, filter))
        .map(
          (m): HomeParticipation => ({
            ...participantRow(m, playerId, teamOf(m, playerId)),
            match: {
              ...matchRow(m),
              participants: sides(m).map((s) => ({
                ...participantRow(m, s.playerId, s.team),
                player: { id: s.playerId, displayName: playerById.get(s.playerId)!.displayName },
              })),
              games: games(m),
              ratingSnapshots: snapshotsOf(playerId).filter((s) => s.matchId === m.id),
            },
          }),
        ),
    homeSnapshots: async (playerId, filter) => {
      const kept = new Set(data.matches.filter((m) => inFilter(m, filter)).map((m) => m.id));
      return snapshotsOf(playerId)
        .filter((s) => kept.has(s.matchId))
        .sort((a, b) => b.matchDate.getTime() - a.matchDate.getTime())
        .slice(0, 20);
    },
    matchesRecordedSince: async () => [],
    recentMatchesWithRatings: async (playerId) =>
      newestFirst
        .filter((m) => playsIn(m, playerId))
        .slice(0, 20)
        .map((m) => ({
          ...participantRow(m, playerId, teamOf(m, playerId)),
          match: {
            ...matchRow(m),
            participants: sides(m).map((s) => ({ ...s, player: { rating: playerById.get(s.playerId)!.rating } })),
          },
        })),
    communityStats: async () => ({ id: 1, ...data.communityStats, updatedAt: now }),

    players: async (ids) => ids.flatMap((id) => (playerById.has(id) ? [playerRow(playerById.get(id)!)] : [])),
    projectionSnapshots: async (playerId): Promise<ProjectionSnapshot[]> =>
      snapshotsOf(playerId)
        .sort((a, b) => a.matchDate.getTime() - b.matchDate.getTime())
        .map(({ matchId, matchDate, rating, effectiveK, expectedScore, runId, playerId: id }) => ({
          matchId, matchDate, rating, effectiveK, expectedScore, runId, playerId: id,
        })),
    recentMatchesWithPlayers: async (playerId) =>
      newestFirst
        .filter((m) => playsIn(m, playerId))
        .slice(0, 50)
        .map((m) => ({
          ...participantRow(m, playerId, teamOf(m, playerId)),
          match: {
            ...matchRow(m),
            participants: sides(m).map((s) => ({
              ...participantRow(m, s.playerId, s.team),
              player: { ...searchRow(playerById.get(s.playerId)!) },
            })),
          },
        })),
    projectionMatches: async (playerId) =>
      newestFirst
        .filter((m) => playsIn(m, playerId))
        .map((m): ProjectionMatch => ({ ...matchRow(m), participants: sides(m), games: games(m) })),

    disputedMatchIds: async () => new Set(),
    badgesShown: async () => new Map(),
  };
}
