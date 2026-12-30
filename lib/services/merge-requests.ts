// Merge review requests (#64): merges that shouldn't happen on their own wait
// here for an Admin. Approve merges through the Merge service; Decline puts an
// Invite-claimed Player, or one whose Guest was retired, back to Unclaimed,
// and the Account keeps its own Player. Each request is decided once. It goes
// to the Admins of a Club both Players are Members of, or to the Vector Team
// when they share none (#82).

import type { Prisma } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/db";
import type { SignedInAdmin } from "@/lib/admin-access";
import { FOUNDERS_CLUB_ID } from "@/lib/clubs";
import { writeAuditEvent } from "@/lib/services/audit";
import { MATCH_RESULT_SELECT, matchResult } from "@/lib/services/disputes";
import { mergePlayers } from "@/lib/services/merge-players";
import { findRecordedTwice } from "@/lib/services/recorded-twice";

/** How many of each Player's Matches the list shows, newest first. */
const MATCHES_SHOWN = 10;

const LIVE_MATCH = { match: { voidedAt: null } } as const;

const PLAYER_SELECT = {
  id: true,
  displayName: true,
  _count: { select: { matchParticipants: { where: LIVE_MATCH } } },
  matchParticipants: {
    where: LIVE_MATCH,
    orderBy: { match: { matchDate: "desc" } },
    take: MATCHES_SHOWN,
    select: { match: { select: { id: true, matchDate: true, ...MATCH_RESULT_SELECT } } },
  },
} as const;

const REQUEST_SELECT = {
  id: true,
  reason: true,
  createdAt: true,
  inviteClaimed: true,
  keepUser: { select: { displayName: true } },
  mergeUser: { select: { displayName: true, guestSince: true } },
  keepPlayer: { select: PLAYER_SELECT },
  mergePlayer: { select: PLAYER_SELECT },
} as const;

type ListedPlayer = Prisma.PlayerGetPayload<{ select: typeof PLAYER_SELECT }>;

/** One side of a request, as the Admin screen shows it. */
export interface MergeSide {
  playerId: string;
  name: string;
  /** The Player's Account's name, or null for none. */
  account: string | null;
  guest: boolean;
  /** Claimed with an Invite: Decline puts it back to Unclaimed. */
  inviteClaimed: boolean;
  matchCount: number;
  /** The newest few, e.g. "Jo & Sam beat Kit & Lee 11–7". */
  matches: { id: string; date: Date; result: string }[];
}

export interface MergeRequestToReview {
  id: string;
  reason: string;
  createdAt: Date;
  /** The Account that keeps its Player. */
  keep: MergeSide;
  /** The Player that would move into it. */
  merge: MergeSide;
}

function side(
  player: ListedPlayer,
  account: { displayName: string; guestSince?: Date | null } | null,
  inviteClaimed: boolean,
): MergeSide {
  return {
    playerId: player.id,
    name: player.displayName,
    account: account?.displayName ?? null,
    guest: Boolean(account?.guestSince),
    inviteClaimed,
    matchCount: player._count.matchParticipants,
    matches: player.matchParticipants.map(({ match }) => ({ id: match.id, date: match.matchDate, result: matchResult(match) })),
  };
}

/** Who decides: the Admins of the open Club, and the Vector Team those of no Club (#82). */
type Decider = Pick<SignedInAdmin, "clubId" | "vectorTeam">;

const forDecider = ({ clubId, vectorTeam }: Decider): Prisma.MergeRequestWhereInput =>
  vectorTeam ? { OR: [{ clubId }, { clubId: null }] } : { clubId };

const decides = (admin: Decider, request: { clubId: string | null }) =>
  request.clubId === admin.clubId || (request.clubId === null && admin.vectorTeam);

/** The requests waiting for this Admin's decision, the oldest first. */
export async function listWaitingMergeRequests(admin: Decider): Promise<MergeRequestToReview[]> {
  const rows = await prisma.mergeRequest.findMany({
    where: { ...forDecider(admin), decidedAt: null },
    orderBy: { createdAt: "asc" },
    select: REQUEST_SELECT,
  });
  return rows.map((r) => ({
    id: r.id,
    reason: r.reason,
    createdAt: r.createdAt,
    keep: side(r.keepPlayer, r.keepUser, false),
    merge: side(r.mergePlayer, r.mergeUser, r.inviteClaimed),
  }));
}

/** Why a merge waits for an Admin, in the app's words: never a name. */
export const REVIEW_REASONS = {
  guestSharedMatch:
    "A Guest added this Account's email, and the Guest's Player played in the same Match as the Account's Player.",
  guestInviteClaimed:
    "A Guest who claimed a Player with an Invite added the email of an Account whose Player already has Matches.",
  inviteSharedMatch: "This Account opened an Invite for a Player who played in the same Match as its own Player.",
  clubMerge: "Club merge: two Players with the same name, at least one of them Unclaimed, are now in this Club.",
  joinedWithLink: "This Account asked to add this Player's Matches when it joined with the Club's link.",
} as const;

export type ReviewReason = (typeof REVIEW_REASONS)[keyof typeof REVIEW_REASONS];

/**
 * The Club whose Admins decide a merge of these two Players: one both are
 * Members of, the Founders Club first. Null when they share none: the Vector
 * Team decides (#82).
 */
async function sharedClubOf(keepPlayerId: string, mergePlayerId: string): Promise<string | null> {
  const memberships = await prisma.clubMember.findMany({
    where: { playerId: { in: [keepPlayerId, mergePlayerId] }, leftAt: null },
    select: { playerId: true, clubId: true },
  });
  const clubsOf = (playerId: string) => memberships.filter((m) => m.playerId === playerId).map((m) => m.clubId);
  const shared = clubsOf(keepPlayerId).filter((clubId) => clubsOf(mergePlayerId).includes(clubId));
  return shared.includes(FOUNDERS_CLUB_ID) ? FOUNDERS_CLUB_ID : (shared[0] ?? null);
}

/**
 * Asks an Admin to decide a merge (#65, #68). One request waits per pair of
 * Players: asking again while one waits adds nothing. Given a Club, its
 * Admins decide (#134); otherwise those of a Club both Players are in.
 */
export async function requestMergeReview({ clubId, ...request }: {
  keepUserId: string;
  keepPlayerId: string;
  mergeUserId: string | null;
  mergePlayerId: string;
  inviteClaimed: boolean;
  reason: ReviewReason;
  clubId?: string;
}): Promise<void> {
  const waiting = await prisma.mergeRequest.findFirst({
    where: { keepPlayerId: request.keepPlayerId, mergePlayerId: request.mergePlayerId, decidedAt: null },
    select: { id: true },
  });
  if (waiting) return;
  const decidingClub = clubId ?? (await sharedClubOf(request.keepPlayerId, request.mergePlayerId));
  await prisma.mergeRequest.create({ data: { clubId: decidingClub, ...request } });
}

export type MergeDecision = "approve" | "decline";

export type DecideResult =
  | { ok: true; message: string }
  | { ok: false; reason: "not_found" | "already_decided" | "merge_refused"; message: string };

const ALREADY_DECIDED: DecideResult = { ok: false, reason: "already_decided", message: "This request was already decided." };

/** Decides a request once. A refused merge leaves it waiting. Another Club's request is not found. */
export async function decideMergeRequest(
  id: string,
  decision: MergeDecision,
  admin: Decider & { userId: string },
): Promise<DecideResult> {
  const adminUserId = admin.userId;
  const request = await prisma.mergeRequest.findUnique({ where: { id } });
  if (!request || !decides(admin, request)) return { ok: false, reason: "not_found", message: "Request not found." };
  if (request.decidedAt) return ALREADY_DECIDED;
  return decision === "approve" ? approve(request, adminUserId) : decline(request, adminUserId);
}

type StoredRequest = NonNullable<Awaited<ReturnType<typeof prisma.mergeRequest.findUnique>>>;

/** Records the decision, only if no one has yet: of two decisions at once, one wins. */
async function claimDecision(db: Pick<typeof prisma, "mergeRequest">, id: string, adminUserId: string, approved: boolean) {
  const { count } = await db.mergeRequest.updateMany({
    where: { id, decidedAt: null },
    data: { decidedAt: new Date(), decidedByUserId: adminUserId, approved },
  });
  return count === 1;
}

async function approve(request: StoredRequest, adminUserId: string): Promise<DecideResult> {
  // Claimed first, so a Decline at the same moment can't also go through. The
  // Merge service runs its own transaction, so a refused or failed merge
  // hands the request back, waiting, and changed nothing.
  if (!(await claimDecision(prisma, request.id, adminUserId, true))) return ALREADY_DECIDED;
  const handBack = () =>
    prisma.mergeRequest.updateMany({
      where: { id: request.id, decidedByUserId: adminUserId },
      data: { decidedAt: null, decidedByUserId: null, approved: null },
    });

  let merged: Awaited<ReturnType<typeof mergePlayers>>;
  try {
    merged = await mergePlayers(request.keepPlayerId, request.mergePlayerId);
  } catch (err) {
    await handBack();
    throw err;
  }
  if (!merged.ok) {
    await handBack();
    return { ok: false, reason: "merge_refused", message: merged.message };
  }

  await giveRetiredGuestsMatches(request);
  await lookForRecordedTwice(request.keepPlayerId);
  const keep = await prisma.player.findUnique({ where: { id: request.keepPlayerId }, select: { displayName: true } });
  await writeAuditEvent(
    {
      entityType: "Player",
      entityId: request.keepPlayerId,
      actionType: "merge_player",
      adminUserId,
      metadata: {
        keepId: request.keepPlayerId,
        mergeId: request.mergePlayerId,
        mergeDisplayName: merged.mergedName,
        mergeRequestId: request.id,
      },
    },
    prisma,
  );
  return { ok: true, message: `Merged ${merged.mergedName} into ${keep?.displayName ?? "their Player"}.` };
}

/**
 * A Guest retired when it added this Account's email (#65) kept the Matches it
 * recorded while the request waited: now they get the Account as Recorder.
 * A failure is only logged: the merge stands.
 */
async function giveRetiredGuestsMatches(request: StoredRequest) {
  const { mergeUserId, keepUserId } = request;
  if (!mergeUserId || !keepUserId) return;
  try {
    await prisma.$transaction(async (tx) => {
      const guest = await tx.user.findUnique({ where: { id: mergeUserId }, select: { guestSince: true, retiredAt: true } });
      if (!guest?.guestSince || !guest.retiredAt) return;
      await tx.match.updateMany({ where: { enteredByUserId: mergeUserId }, data: { enteredByUserId: keepUserId } });
    });
  } catch (err) {
    console.error("[merge review] Moving the Guest's recorded Matches failed:", err instanceof Error ? err.message : err);
  }
}

/**
 * After two Players are merged, two of the kept Player's Matches may now be
 * identical (#87): each Club they play in is checked. A failed check is only
 * logged: the merge stands.
 */
async function lookForRecordedTwice(keepPlayerId: string) {
  try {
    const clubs = await prisma.match.findMany({
      where: { voidedAt: null, participants: { some: { playerId: keepPlayerId } } },
      select: { clubId: true },
      distinct: ["clubId"],
    });
    for (const clubId of new Set(clubs.map((c) => c.clubId))) {
      await findRecordedTwice(prisma, clubId, { playerId: keepPlayerId });
    }
  } catch (err) {
    console.error("[merge review] The Recorded twice check failed:", err instanceof Error ? err.message : err);
  }
}

async function decline(request: StoredRequest, adminUserId: string): Promise<DecideResult> {
  return prisma.$transaction(async (tx): Promise<DecideResult> => {
    if (!(await claimDecision(tx, request.id, adminUserId, false))) return ALREADY_DECIDED;
    // A Guest retired when its work moved (#65) can't use its Player any more.
    const mergeUser = request.mergeUserId
      ? await tx.user.findUnique({ where: { id: request.mergeUserId }, select: { retiredAt: true } })
      : null;
    if (!request.inviteClaimed && !mergeUser?.retiredAt) return { ok: true, message: "Declined." };

    // Back to Unclaimed, if it's still that Account's Player: an Invite can
    // hand it to its owner later.
    const { count } = await tx.player.updateMany({
      where: { id: request.mergePlayerId, userId: request.mergeUserId, deletedAt: null },
      data: { userId: null, claimed: false, claimedAt: null, trustTier: "unverified" },
    });
    if (count === 0) return { ok: true, message: "Declined." };

    const player = await tx.player.findUnique({ where: { id: request.mergePlayerId }, select: { displayName: true } });
    await writeAuditEvent(
      {
        entityType: "Player",
        entityId: request.mergePlayerId,
        actionType: "unclaim_profile",
        adminUserId,
        metadata: { unclaimedUserId: request.mergeUserId, mergeRequestId: request.id },
      },
      tx,
    );
    return { ok: true, message: `Declined. ${player?.displayName ?? "The Player"} is Unclaimed again.` };
  });
}
