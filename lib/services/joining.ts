// Joining a Club with its link (#59, #60), or as a Guest with an Invite (#67).
// A signed-in Player joining is first asked whether they played there before
// under another name (#134).

import type { Prisma } from "@/app/generated/prisma/client";
import { CLUB_GONE_SELECT, FOUNDERS_CLUB_ID, isClubGone } from "@/lib/clubs";
import { prisma } from "@/lib/db";
import { guestPlaceholderEmail, newDeviceSecret } from "@/lib/guests";
import { nameKey } from "@/lib/name-key";
import { writeAuditEvent } from "@/lib/services/audit";
import { REVIEW_REASONS, requestMergeReview } from "@/lib/services/merge-requests";
import { generateUniqueHandle, isUniqueClash, unusablePasswordHash } from "@/lib/services/new-accounts";

export type MemberJoin = "joined" | "already_member" | "no_player";

/**
 * Makes the Account's Player a Member of the Club, once. Someone who left
 * comes back. An Account with no Player yet gets one under its name, a
 * Member of this Club (#83), so it joins the group rather than starting its
 * own Club with its first Match; its history can still come with an Invite.
 * Only an Account with no name yet has nothing to make a Member. A Member
 * opens the Club (#78), as they asked to go there, even if they already were one.
 */
export async function joinAsMember(userId: string, clubId: string): Promise<MemberJoin> {
  const player = await prisma.player.findFirst({ where: { userId, deletedAt: null }, select: { id: true } });
  if (!player) return joinWithNewPlayer(userId, clubId);

  const existing = await prisma.clubMember.findUnique({ where: { clubId_playerId: { clubId, playerId: player.id } } });
  const already = existing !== null && !existing.leftAt;
  if (!already) await makeMember(prisma, clubId, player.id);
  await prisma.user.update({ where: { id: userId }, data: { openClubId: clubId } });
  return already ? "already_member" : "joined";
}

/** An Account with no Player joins (#83): a Player under its name, a Member of the Club, which opens. */
async function joinWithNewPlayer(userId: string, clubId: string): Promise<MemberJoin> {
  const account = await prisma.user.findUnique({
    where: { id: userId },
    select: { displayName: true, emailVerifiedAt: true, guestSince: true },
  });
  const name = account?.displayName.trim();
  if (!account || !name) return "no_player";

  const now = new Date();
  const player = await prisma.player.create({
    data: {
      userId,
      displayName: name,
      claimed: true,
      claimedAt: now,
      trustTier: account.emailVerifiedAt && !account.guestSince ? "verified_email" : "unverified",
      clubMemberships: { create: { clubId } },
    },
    select: { id: true },
  });
  await prisma.user.update({ where: { id: userId }, data: { openClubId: clubId } });
  await writeAuditEvent(
    {
      entityType: "Player",
      entityId: player.id,
      actionType: "claim_profile",
      metadata: { createdByUserId: userId, type: "joined_with_new_player", clubId },
      clubId,
    },
    prisma,
  );
  return "joined";
}

/** One of the Club's Unclaimed Players, as "Played here before?" lists them (#134). */
export interface UnclaimedToPick {
  id: string;
  name: string;
  /** Their live Matches: Void ones aren't counted. */
  matchCount: number;
  /** ISO time of their newest live Match, or null for none. */
  lastPlayed: string | null;
  /** Their Nickname starts with the first word of the joiner's own, ignoring case. */
  likely: boolean;
}

const LIVE_MATCH = { match: { voidedAt: null } } as const;

/**
 * Whether joining asks "Played here before?" (#134), and whom it lists: the
 * Club's Unclaimed Players, the likely ones first, each group the newest
 * played first. Null when it doesn't ask: the Account has no Player of its
 * own yet, the Player is already a Member, or the Club has no Unclaimed
 * Players. It only reads.
 */
export async function playedHereBefore(userId: string, clubId: string): Promise<UnclaimedToPick[] | null> {
  const own = await prisma.player.findFirst({ where: { userId, deletedAt: null }, select: { id: true, displayName: true } });
  if (!own) return null;
  const membership = await prisma.clubMember.findUnique({
    where: { clubId_playerId: { clubId, playerId: own.id } },
    select: { leftAt: true },
  });
  if (membership && !membership.leftAt) return null;

  const rows = await prisma.clubMember.findMany({
    where: { clubId, leftAt: null, player: { userId: null, deletedAt: null } },
    select: {
      player: {
        select: {
          id: true,
          displayName: true,
          _count: { select: { matchParticipants: { where: LIVE_MATCH } } },
          matchParticipants: {
            where: LIVE_MATCH,
            orderBy: { match: { matchDate: "desc" } },
            take: 1,
            select: { match: { select: { matchDate: true } } },
          },
        },
      },
    },
  });
  if (rows.length === 0) return null;

  const firstWord = nameKey(own.displayName).split(" ")[0];
  const players = rows.map(({ player }): UnclaimedToPick => ({
    id: player.id,
    name: player.displayName,
    matchCount: player._count.matchParticipants,
    lastPlayed: player.matchParticipants[0]?.match.matchDate.toISOString() ?? null,
    likely: firstWord !== "" && nameKey(player.displayName).startsWith(firstWord),
  }));
  return players.sort(
    (a, b) => Number(b.likely) - Number(a.likely) || (b.lastPlayed ?? "").localeCompare(a.lastPlayed ?? ""),
  );
}

/**
 * After joining (#134): asks the Club's Admins to merge the picked Unclaimed
 * Player into the Account's own. Returns the picked Player's Nickname, or null
 * when nothing was asked: it was claimed, merged or left the Club meanwhile.
 */
export async function askToAddMatches(
  userId: string,
  clubId: string,
  pickedPlayerId: string,
): Promise<string | null> {
  const [own, picked] = await Promise.all([
    prisma.player.findFirst({ where: { userId, deletedAt: null }, select: { id: true } }),
    prisma.player.findFirst({
      where: { id: pickedPlayerId, userId: null, deletedAt: null, clubMemberships: { some: { clubId, leftAt: null } } },
      select: { displayName: true },
    }),
  ]);
  if (!own || !picked) return null;
  await requestMergeReview({
    clubId,
    keepUserId: userId,
    keepPlayerId: own.id,
    mergeUserId: null,
    mergePlayerId: pickedPlayerId,
    inviteClaimed: false,
    reason: REVIEW_REASONS.joinedWithLink,
  });
  return picked.displayName;
}

/**
 * Home's done notice after asking (#134): the Club whose Admins were asked,
 * and the picked Player's Nickname, while the Account's request waits.
 */
export async function askedWhenJoining(
  userId: string,
  pickedPlayerId: string,
): Promise<{ clubName: string; name: string } | null> {
  const request = await prisma.mergeRequest.findFirst({
    where: { keepUserId: userId, mergePlayerId: pickedPlayerId, decidedAt: null, reason: REVIEW_REASONS.joinedWithLink },
    select: { club: { select: { name: true } }, mergePlayer: { select: { displayName: true } } },
  });
  return request?.club ? { clubName: request.club.name, name: request.mergePlayer.displayName } : null;
}

/**
 * Makes the Player a current Member of the Club: someone who left comes back.
 * An upsert, so two at once make one membership.
 */
export async function makeMember(
  db: Pick<Prisma.TransactionClient, "clubMember">,
  clubId: string,
  playerId: string,
): Promise<void> {
  await db.clubMember.upsert({
    where: { clubId_playerId: { clubId, playerId } },
    create: { clubId, playerId },
    update: { leftAt: null },
  });
}

/**
 * The Club an Invite joins, or null when it no longer can: its Club is gone,
 * or its Player was removed from the Club, and comes back only with the Join
 * link. An Invite made before Clubs is the Founders Club's.
 */
export async function inviteClubOf(
  db: Pick<Prisma.TransactionClient, "club" | "clubMember">,
  invite: { clubId: string | null; playerId: string },
): Promise<string | null> {
  const clubId = invite.clubId ?? FOUNDERS_CLUB_ID;
  const [club, membership] = await Promise.all([
    db.club.findUnique({ where: { id: clubId }, select: CLUB_GONE_SELECT }),
    db.clubMember.findUnique({
      where: { clubId_playerId: { clubId, playerId: invite.playerId } },
      select: { leftAt: true },
    }),
  ]);
  if (isClubGone(club) || membership?.leftAt) return null;
  return clubId;
}

/** Which kinds of current Member of the Club already have a name (#61). */
export interface NameMatches {
  /** A Member whose Player has an Account with an email: they can sign in. */
  account: boolean;
  /** An Unclaimed Member: theirs to get with an Invite. */
  unclaimed: boolean;
  /** A Member who is a Guest, perhaps on another phone. */
  guest: boolean;
}

/**
 * The name check before a Guest is made (#61): the Club's current Members
 * with the same name key, or null when no one has it. It only answers:
 * typing a name never hands over anyone's history.
 */
export async function findNameMatches(name: string, clubId: string): Promise<NameMatches | null> {
  // Compared in code, so stored names with odd spacing match too. A Club's
  // Members are few, and this runs only when someone joins.
  const rows = await prisma.clubMember.findMany({
    where: { clubId, leftAt: null, player: { deletedAt: null } },
    select: { player: { select: { displayName: true, userId: true, user: { select: { guestSince: true } } } } },
  });
  const key = nameKey(name);
  const same = rows.map((r) => r.player).filter((p) => nameKey(p.displayName) === key);
  if (same.length === 0) return null;
  return {
    account: same.some((p) => p.userId !== null && !p.user?.guestSince),
    unclaimed: same.some((p) => p.userId === null),
    guest: same.some((p) => p.userId !== null && Boolean(p.user?.guestSince)),
  };
}

/**
 * Makes a Guest (#60, ADR 0003): an Account with only a name, its Player and
 * its membership in this Club, all at once, with the Club open (#78). With no
 * Club (#83), someone who found Vector on their own: their first Match starts
 * their Club. Returns the device secret, which the caller puts in the
 * device's cookie and never anywhere else; only its hash is stored.
 */
export async function createGuest(name: string, clubId: string | null, now: Date): Promise<{ secret: string }> {
  const { secret, hash } = newDeviceSecret();

  for (let attempt = 0; ; attempt++) {
    try {
      const guest = await prisma.user.create({
        data: {
          ...(await guestAccount(name, hash, now, clubId)),
          player: {
            create: {
              displayName: name,
              claimed: true,
              claimedAt: now,
              trustTier: "unverified",
              ...(clubId ? { clubMemberships: { create: { clubId } } } : {}),
            },
          },
        },
        select: { id: true, player: { select: { id: true } } },
      });

      await writeAuditEvent(
        {
          entityType: "Player",
          entityId: guest.player!.id,
          actionType: "claim_profile",
          metadata: { createdByUserId: guest.id, type: clubId ? "guest_joined" : "guest_started", clubId },
          clubId,
        },
        prisma,
      );
      return { secret };
    } catch (err) {
      // Someone took the same handle a moment ago: try the next one.
      if (!isUniqueClash(err) || attempt >= 2) throw err;
    }
  }
}

/** The Invite a newcomer opened (#67), and its Unclaimed Player. */
export interface InviteForNewcomer {
  id: string;
  player: { id: string; displayName: string };
}

/** Why a newcomer got nothing: the Invite was used, or its Player claimed, a moment ago. */
export type InviteRefusal = "used" | "claimed";

export type InviteGuest = { ok: true; secret: string; guestId: string } | { ok: false; refusal: InviteRefusal };

/** Thrown inside the transaction to undo it. */
class Refusal extends Error {
  constructor(readonly refusal: InviteRefusal) {
    super(refusal);
  }
}

/**
 * A newcomer opened an Invite (#67): makes a Guest that has already claimed
 * the Invite's Player, under the Player's name, as a Member of the Club. All
 * of it happens at once or not at all. The Invite is used first, so of two
 * opened at the same moment only one goes on. Returns the device secret, as
 * createGuest does.
 */
export async function createGuestForInvite(invite: InviteForNewcomer, clubId: string, now: Date): Promise<InviteGuest> {
  const { secret, hash } = newDeviceSecret();
  const { player } = invite;

  for (let attempt = 0; ; attempt++) {
    try {
      const guestId = await prisma.$transaction(async (tx) => {
        const used = await tx.inviteToken.updateMany({ where: { id: invite.id, claimedAt: null }, data: { claimedAt: now } });
        if (used.count === 0) throw new Refusal("used");

        const guest = await tx.user.create({ data: await guestAccount(player.displayName, hash, now, clubId), select: { id: true } });
        const claimed = await tx.player.updateMany({
          where: { id: player.id, userId: null, deletedAt: null },
          data: { userId: guest.id, claimed: true, claimedAt: now, trustTier: "unverified" },
        });
        if (claimed.count === 0) throw new Refusal("claimed");

        await tx.inviteToken.update({ where: { id: invite.id }, data: { claimedByUserId: guest.id } });
        await makeMember(tx, clubId, player.id);
        await writeAuditEvent(
          {
            entityType: "Player",
            entityId: player.id,
            actionType: "claim_via_invite",
            metadata: { claimedByUserId: guest.id, inviteTokenId: invite.id, type: "guest_via_invite", clubId },
            clubId,
          },
          tx,
        );
        return guest.id;
      });
      return { ok: true, secret, guestId };
    } catch (err) {
      if (err instanceof Refusal) return { ok: false, refusal: err.refusal };
      // Someone took the same handle a moment ago: try the next one.
      if (!isUniqueClash(err) || attempt >= 2) throw err;
    }
  }
}

/** A new Guest Account's own fields (ADR 0003): a name, and no email or password. */
async function guestAccount(name: string, deviceSecretHash: string, now: Date, clubId: string | null) {
  return {
    openClubId: clubId,
    email: guestPlaceholderEmail(),
    displayName: name,
    handle: await generateUniqueHandle(name),
    passwordHash: unusablePasswordHash(),
    guestSince: now,
    deviceSecretHash,
  };
}
