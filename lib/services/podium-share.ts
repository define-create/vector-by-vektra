/**
 * A shared Podium (#106): an Event's Podium frozen when a Player who played
 * in it shares it. The link's page and picture show only this snapshot.
 */

import crypto from "crypto";
import { type Prisma } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/db";
import { buildEventData } from "@/lib/services/events";
import { databaseSourceFor } from "@/lib/screen-data/database";
import { clubDayKey, CLUB_TIME_ZONE } from "@/lib/time/club-day";

/** A Player on the Podium, as they were when it was shared. */
export interface PodiumPlace {
  rank: number;
  displayName: string;
  wins: number;
  losses: number;
}

/** What a shared Podium keeps. Names only: no ids, no Ratings. */
export interface PodiumSnapshot {
  event: string;
  club: string | null;
  /** The Club Day of the Event's latest Match, as "2026-12-21". */
  date: string;
  players: number;
  matches: number;
  podium: PodiumPlace[];
  sharedBy: string;
  /** The Club Day it was shared, as "2026-12-21". */
  sharedOn: string;
}

export type ShareResult =
  | { ok: true; token: string }
  | { ok: false; reason: "no_matches" | "not_in_event" };

/** Hashes a share's token: only the hash is stored. */
export function podiumTokenHash(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

/**
 * Shares an Event's Podium in a Club for an Account. Only a Player who played
 * in the Event may share it.
 */
export async function sharePodium(userId: string, clubId: string, tag: string): Promise<ShareResult> {
  const source = databaseSourceFor(clubId);
  const { leaderboard, matches } = await buildEventData(source, tag);
  if (matches.length === 0) return { ok: false, reason: "no_matches" };

  const me = await source.playerOfAccount(userId);
  const mine = me ? leaderboard.find((p) => p.id === me.id) : undefined;
  if (!mine) return { ok: false, reason: "not_in_event" };

  const club = await prisma.club.findUnique({ where: { id: clubId }, select: { name: true, timeZone: true } });
  const timeZone = club?.timeZone ?? CLUB_TIME_ZONE;
  const snapshot: PodiumSnapshot = {
    event: tag,
    club: club?.name ?? null,
    date: clubDayKey(new Date(matches[0]!.matchDate), timeZone),
    players: leaderboard.length,
    matches: matches.length,
    podium: leaderboard
      .filter((p) => p.rank <= 3)
      .map(({ rank, displayName, wins, losses }) => ({ rank, displayName, wins, losses })),
    sharedBy: mine.displayName,
    sharedOn: clubDayKey(new Date(), timeZone),
  };

  const token = crypto.randomBytes(32).toString("hex");
  await prisma.podiumShare.create({
    data: { tokenHash: podiumTokenHash(token), createdByUserId: userId, snapshotJson: snapshot as unknown as Prisma.InputJsonValue },
  });
  return { ok: true, token };
}

/** A shared Podium by its link's token, or null if there's none. */
export async function findPodiumShare(token: string): Promise<PodiumSnapshot | null> {
  const share = await prisma.podiumShare.findUnique({ where: { tokenHash: podiumTokenHash(token) } });
  return share ? (share.snapshotJson as unknown as PodiumSnapshot) : null;
}

/** Counts a visit to a shared Podium's page. Never holds up the page. */
export function countPodiumView(token: string): void {
  prisma.podiumShare
    .update({ where: { tokenHash: podiumTokenHash(token) }, data: { viewCount: { increment: 1 } } })
    .catch(() => {});
}
