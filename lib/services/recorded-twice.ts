/**
 * "Recorded twice?" (#87): live Matches in one Club with the same Teams, Club
 * Day and score. A Club merge can bring two records of one Match together,
 * and so can merging two Players (two Bobs become one). The check runs at the
 * Club merge and after each approved merge review; what it finds waits for
 * the Club's Admins. Nothing is Voided on its own: an Admin Voids one copy,
 * with the usual Void (Ratings are recalculated), or keeps both, which is
 * remembered, so that pair isn't listed again.
 */

import type { Prisma } from "@/app/generated/prisma/client";
import { resultText } from "@/lib/dispute";
import { computeMatchFingerprint } from "@/lib/services/matchFingerprint";

type Db = Pick<Prisma.TransactionClient, "club" | "match" | "matchParticipant" | "game" | "player" | "user" | "recordedTwice">;

/** The Players and Games of these Matches, read together. */
function playersAndGames(db: Db, matchIds: string[]) {
  return Promise.all([
    db.matchParticipant.findMany({ where: { matchId: { in: matchIds } }, select: { matchId: true, playerId: true, team: true } }),
    db.game.findMany({
      where: { matchId: { in: matchIds } },
      select: { matchId: true, gameOrder: true, team1Score: true, team2Score: true },
    }),
  ]);
}

/** What two records of one Match share: their Teams, Club Day and score, as a fingerprint worked out now. */
async function sameMatchKeys(db: Db, matchIds: string[], timeZone: string) {
  const [[participants, games], matches] = await Promise.all([
    playersAndGames(db, matchIds),
    db.match.findMany({ where: { id: { in: matchIds } }, select: { id: true, matchDate: true } }),
  ]);
  const keys = new Map<string, string>();
  for (const m of matches) {
    const own = participants.filter((p) => p.matchId === m.id);
    const team1 = own.filter((p) => p.team === 1).map((p) => p.playerId);
    const team2 = own.filter((p) => p.team === 2).map((p) => p.playerId);
    const scores = games.filter((g) => g.matchId === m.id);
    if (team1.length !== 2 || team2.length !== 2 || scores.length === 0) continue;
    keys.set(m.id, computeMatchFingerprint([team1[0], team1[1]], [team2[0], team2[1]], m.matchDate, scores, timeZone));
  }
  return keys;
}

/**
 * Looks for Matches recorded twice in the Club, and notes each new pair. With
 * a Player, only their Matches: after two Players are merged, any new pair has
 * the kept Player in both. Answers how many pairs it noted.
 */
export async function findRecordedTwice(db: Db, clubId: string, only?: { playerId: string }): Promise<number> {
  const club = await db.club.findUnique({ where: { id: clubId }, select: { timeZone: true } });
  if (!club) return 0;
  const live = await db.match.findMany({
    where: { clubId, voidedAt: null, ...(only ? { participants: { some: { playerId: only.playerId } } } : {}) },
    select: { id: true },
  });
  if (live.length < 2) return 0;

  const groups = new Map<string, string[]>();
  for (const [id, key] of await sameMatchKeys(db, live.map((m) => m.id), club.timeZone)) {
    groups.set(key, [...(groups.get(key) ?? []), id]);
  }

  let noted = 0;
  for (const ids of groups.values()) {
    const sorted = [...ids].sort();
    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length; j++) {
        const pair = { firstMatchId: sorted[i], secondMatchId: sorted[j] };
        // Noted once: a pair that was kept stays kept. An upsert, so two checks at once can't clash.
        const known = await db.recordedTwice.findUnique({ where: { firstMatchId_secondMatchId: pair } });
        if (known) continue;
        await db.recordedTwice.upsert({ where: { firstMatchId_secondMatchId: pair }, create: { clubId, ...pair }, update: {} });
        noted++;
      }
    }
  }
  return noted;
}

/** One copy, as the Admin screen shows it. */
export interface RecordedCopy {
  id: string;
  matchDate: Date;
  /** e.g. "Sam & Jordan beat Riley & Casey 11–7". */
  result: string;
  /** Who recorded it, and when. */
  recordedBy: string;
  recordedAt: Date;
}

export interface RecordedTwicePair {
  id: string;
  copies: [RecordedCopy, RecordedCopy];
}

/** The Club's pairs still waiting: neither copy Void, and not kept. The newest Matches first. */
export async function listRecordedTwice(db: Db, clubId: string): Promise<RecordedTwicePair[]> {
  const pairs = await db.recordedTwice.findMany({ where: { clubId, keptAt: null } });
  if (pairs.length === 0) return [];
  const ids = [...new Set(pairs.flatMap((p) => [p.firstMatchId, p.secondMatchId]))];
  const [matches, [participants, games]] = await Promise.all([
    db.match.findMany({
      where: { id: { in: ids }, voidedAt: null, clubId },
      select: { id: true, matchDate: true, createdAt: true, enteredByUserId: true },
    }),
    playersAndGames(db, ids),
  ]);
  const [players, recorders] = await Promise.all([
    db.player.findMany({ where: { id: { in: [...new Set(participants.map((p) => p.playerId))] } }, select: { id: true, displayName: true } }),
    db.user.findMany({ where: { id: { in: [...new Set(matches.map((m) => m.enteredByUserId))] } }, select: { id: true, displayName: true } }),
  ]);

  const copy = (id: string): RecordedCopy | null => {
    const m = matches.find((x) => x.id === id);
    if (!m) return null;
    const names = (team: number) =>
      participants
        .filter((p) => p.matchId === id && p.team === team)
        .map((p) => players.find((pl) => pl.id === p.playerId)?.displayName ?? "Unknown")
        .sort();
    const scores = games.filter((g) => g.matchId === id).sort((a, b) => a.gameOrder - b.gameOrder);
    return {
      id,
      matchDate: m.matchDate,
      result: resultText(names(1), names(2), scores),
      recordedBy: recorders.find((u) => u.id === m.enteredByUserId)?.displayName ?? "",
      recordedAt: m.createdAt,
    };
  };

  return pairs
    .map((p) => ({ id: p.id, first: copy(p.firstMatchId), second: copy(p.secondMatchId) }))
    .filter((p): p is { id: string; first: RecordedCopy; second: RecordedCopy } => p.first !== null && p.second !== null)
    .map((p) => ({ id: p.id, copies: [p.first, p.second] as [RecordedCopy, RecordedCopy] }))
    .sort((a, b) => b.copies[0].matchDate.getTime() - a.copies[0].matchDate.getTime());
}

/** Keeps both copies: the pair isn't listed again. Answers false for a pair not in the Club, or already kept. */
export async function keepBoth(db: Db, pairId: string, clubId: string, byUserId: string, now: Date): Promise<boolean> {
  const { count } = await db.recordedTwice.updateMany({
    where: { id: pairId, clubId, keptAt: null },
    data: { keptAt: now, keptByUserId: byUserId },
  });
  return count === 1;
}
