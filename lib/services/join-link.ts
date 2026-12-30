// A Club's join link (#59). Newcomers open it, or scan its QR code, to join.
//
// Only a hash of the token is stored, yet Admins can show the link at any
// time: the token is made from a server secret, the Club and when the link
// was last replaced, so it's worked out again whenever it's needed.
// Replacing the link changes that time, so the old token stops matching at
// once.

import crypto from "crypto";
import type { Prisma } from "@/app/generated/prisma/client";
import { environment } from "@/lib/environment";
import { sha256Hex } from "@/lib/hash";

type Db = Pick<Prisma.TransactionClient, "club">;

function secret(): string {
  const value = process.env.NEXTAUTH_SECRET ?? process.env.AUTH_SECRET;
  if (!value) throw new Error("NEXTAUTH_SECRET is not set.");
  return value;
}

function tokenFor(clubId: string, replacedAt: Date): string {
  return crypto
    .createHmac("sha256", secret())
    .update(`join:${clubId}:${replacedAt.getTime()}`)
    .digest()
    .subarray(0, 16)
    .toString("base64url");
}

const hashOf = sha256Hex;

export function joinUrl(token: string): string {
  return `${environment.baseUrl}/join/${token}`;
}

export interface JoinLink {
  clubId: string;
  clubName: string;
  url: string;
  /** Whether it was ever copied or shared (#84): until then, the share screen offers to rename the Club. */
  shared: boolean;
}

/**
 * The Club's current join link. A Club that has never had one gets it now:
 * if two Admins open it at once, only the first one's link is kept, and both
 * are shown it. A Club whose stored hash no longer matches (the server
 * secret changed, or Refresh dev cleared it) gets its hash brought up to
 * date, which is why changing the secret changes every join link.
 */
export async function currentJoinLink(db: Db, clubId: string, now: Date): Promise<JoinLink | null> {
  let club = await db.club.findUnique({ where: { id: clubId } });
  if (!club) return null;

  if (!club.joinTokenReplacedAt) {
    await db.club.updateMany({
      where: { id: club.id, joinTokenReplacedAt: null },
      data: { joinTokenHash: hashOf(tokenFor(club.id, now)), joinTokenReplacedAt: now },
    });
    club = await db.club.findUnique({ where: { id: clubId } });
    if (!club?.joinTokenReplacedAt) return null;
  }

  const token = tokenFor(club.id, club.joinTokenReplacedAt);
  if (club.joinTokenHash !== hashOf(token)) {
    await db.club.update({ where: { id: club.id }, data: { joinTokenHash: hashOf(token) } });
  }
  return toJoinLink(club, token);
}

function toJoinLink(club: { id: string; name: string; joinLinkSharedAt: Date | null }, token: string): JoinLink {
  return { clubId: club.id, clubName: club.name, url: joinUrl(token), shared: club.joinLinkSharedAt !== null };
}

/**
 * Notes that the Club's join link was copied or shared (#84). Answers whether
 * this was the first time: only the first time is kept.
 */
export async function noteJoinLinkShared(db: Db, clubId: string, now: Date): Promise<boolean> {
  const { count } = await db.club.updateMany({ where: { id: clubId, joinLinkSharedAt: null }, data: { joinLinkSharedAt: now } });
  return count === 1;
}

/** A new join link; the old one stops working at once. */
export async function replaceJoinLink(db: Db, clubId: string, now: Date): Promise<JoinLink | null> {
  const club = await db.club.findUnique({ where: { id: clubId } });
  if (!club) return null;

  const token = tokenFor(club.id, now);
  await db.club.update({
    where: { id: club.id },
    data: { joinTokenHash: hashOf(token), joinTokenReplacedAt: now },
  });
  return toJoinLink(club, token);
}

/** How many Club merges a link is followed through, at most. */
const MAX_MERGES_FOLLOWED = 5;

/**
 * The open Club this token joins, or null for a replaced or unknown one.
 * The link of a Club that was merged into another (#86) joins that one,
 * until its own link is replaced after the Club merge.
 */
export async function clubForJoinToken(db: Db, token: string): Promise<{ id: string; name: string } | null> {
  if (!token) return null;
  let club = await db.club.findUnique({ where: { joinTokenHash: hashOf(token) } });
  for (let hops = 0; club?.mergedIntoId && club.mergedAt && hops < MAX_MERGES_FOLLOWED; hops++) {
    const mergedAt: Date = club.mergedAt;
    const into = await db.club.findUnique({ where: { id: club.mergedIntoId } });
    club = into && into.joinTokenReplacedAt && into.joinTokenReplacedAt <= mergedAt ? into : null;
  }
  return club && !club.closedAt && !club.deletedAt && !club.mergedIntoId ? { id: club.id, name: club.name } : null;
}

/** The token in a join link as pasted: the whole link, or only its last part. */
export function tokenFromJoinLink(link: string): string {
  const text = link.trim();
  const match = /\/join\/([A-Za-z0-9_-]+)/.exec(text);
  return match ? match[1] : /^[A-Za-z0-9_-]+$/.test(text) ? text : "";
}

/** What someone sees when a join link doesn't work: the join page shows it as an empty screen's Headline and words. */
export const DEAD_LINK_TITLE = "This link no longer works";
export const DEAD_LINK_WORDS = "Ask a member for the current one.";
export const DEAD_LINK_MESSAGE = `${DEAD_LINK_TITLE}. ${DEAD_LINK_WORDS}`;
