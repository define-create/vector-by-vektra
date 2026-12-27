/**
 * Club merge (#86, ADR 0005): Club B is absorbed into Club A, for one group
 * that ended up in two Clubs.
 *
 * - **Who:** an Account that's an Admin of both Clubs merges directly, and so
 *   does the Vector Team, for any two. Otherwise an Admin of B asks, with A's
 *   join link, and an Admin of A accepts or declines. Every one of them needs
 *   an email. A request waits until it's answered or withdrawn: it never
 *   expires and is never accepted on its own.
 * - **What moves:** B's Matches (Void ones too, as history), Events with their
 *   Rosters, current memberships, roles, and waiting merge review requests.
 *   Someone in both Clubs ends up with one membership and one of each role.
 *   A keeps its name, time zone, join link and settings. Ratings don't
 *   change: no Match's Players or score do. Fingerprints of moved Matches are
 *   worked out again with A's Club Days; one that would clash with a live
 *   Match is left empty, so both Matches stay (the next ticket lists them).
 * - **B is kept,** marked as merged into A, and leaves every screen. Its old
 *   join link joins A until A's link is replaced (join-link.ts).
 * - **The Founders Club** is never absorbed into another; others can join it.
 * - A Club merge can't be undone.
 *
 * - **Afterwards (#87):** same-name Players it brought together, at least one
 *   of them Unclaimed, become merge review requests for A's Admins, and
 *   Matches that look recorded twice are listed for them. Nothing is merged
 *   or Voided on its own.
 *
 * Each change runs inside a transaction, with both Clubs locked.
 */

import type { Prisma } from "@/app/generated/prisma/client";
import { CLUB_NOT_GONE, FOUNDERS_CLUB_ID, isClubGone } from "@/lib/clubs";
import { isGuest } from "@/lib/guests";
import { nameKey } from "@/lib/name-key";
import { sendClubMergedEmail, sendClubMergeRequestEmail } from "@/lib/email";
import { adminEmails } from "@/lib/services/club-roles";
import { writeAuditEvent } from "@/lib/services/audit";
import { makeMember } from "@/lib/services/joining";
import { computeMatchFingerprint } from "@/lib/services/matchFingerprint";
import { REVIEW_REASONS } from "@/lib/services/merge-requests";
import { findRecordedTwice } from "@/lib/services/recorded-twice";
import { takeBackClashes } from "@/lib/services/honours";

type Tx = Pick<
  Prisma.TransactionClient,
  | "user"
  | "player"
  | "club"
  | "clubMember"
  | "clubRole"
  | "inviteToken"
  | "match"
  | "matchParticipant"
  | "game"
  | "event"
  | "mergeRequest"
  | "clubMergeRequest"
  | "clubMergeNotice"
  | "recordedTwice"
  | "givenBadge"
  | "auditEvent"
  | "$queryRaw"
>;

type Db = Omit<Tx, "$queryRaw">;

/** Why two Clubs can't be merged. */
export type ClubMergeRefusal = "same_club" | "founders" | "not_found" | "closed";

export const CLUB_MERGE_REFUSALS: Record<ClubMergeRefusal, string> = {
  same_club: "That's this Club's own link. Paste the link of the Club to merge into.",
  founders: "The Founders Club can't be merged into another Club. Other Clubs can join it.",
  not_found: "That Club isn't there any more.",
  closed: "A closed Club can't be merged.",
};

/** What a Club merge would move from B into A, for the confirmation. */
export interface ClubMergeMoves {
  /** Matches that aren't Void. */
  matches: number;
  events: number;
  members: number;
  roles: number;
  /** Merge review requests still waiting for an Admin. */
  reviews: number;
}

interface ClubRow {
  id: string;
  name: string;
  timeZone: string;
  closedAt: Date | null;
  deletedAt: Date | null;
  mergedIntoId: string | null;
  joinTokenReplacedAt: Date | null;
}

const CLUB_SELECT = {
  id: true,
  name: true,
  timeZone: true,
  closedAt: true,
  deletedAt: true,
  mergedIntoId: true,
  joinTokenReplacedAt: true,
} as const;

/** Who makes a Club merge, or asks for one: B into A. */
export interface ClubMergeChange {
  fromClubId: string;
  intoClubId: string;
  byUserId: string;
}

/** A Club's name from a list of Clubs read together, or "" when it isn't there. */
const nameIn = (clubs: { id: string; name: string }[]) => (id: string) => clubs.find((c) => c.id === id)?.name ?? "";

/** Whether B can be absorbed into A, and the two Clubs when it can. */
async function mergeableClubs(
  db: Db,
  fromClubId: string,
  intoClubId: string,
): Promise<{ refusal: ClubMergeRefusal } | { from: ClubRow; into: ClubRow }> {
  if (fromClubId === intoClubId) return { refusal: "same_club" };
  if (fromClubId === FOUNDERS_CLUB_ID) return { refusal: "founders" };
  const clubs = (await db.club.findMany({
    where: { id: { in: [fromClubId, intoClubId] } },
    select: CLUB_SELECT,
  })) as ClubRow[];
  const from = clubs.find((c) => c.id === fromClubId);
  const into = clubs.find((c) => c.id === intoClubId);
  if (!from || !into || isClubGone(from) || isClubGone(into)) return { refusal: "not_found" };
  if (from.closedAt || into.closedAt) return { refusal: "closed" };
  return { from, into };
}

/** Whether the Account may merge B into A without asking: an Admin of both, or the Vector Team. */
export async function mergesClubsDirectly(db: Pick<Db, "user" | "clubRole">, userId: string, fromClubId: string, intoClubId: string) {
  const account = await db.user.findUnique({ where: { id: userId }, select: { vectorTeamSince: true } });
  if (account?.vectorTeamSince) return true;
  const admin = await db.clubRole.count({ where: { userId, role: "admin", clubId: { in: [fromClubId, intoClubId] } } });
  return admin === 2;
}

/** What would move from B into A. */
export async function clubMergeMoves(db: Db, fromClubId: string): Promise<ClubMergeMoves> {
  const [matches, events, members, roles, reviews] = await Promise.all([
    db.match.count({ where: { clubId: fromClubId, voidedAt: null } }),
    db.event.count({ where: { clubId: fromClubId } }),
    db.clubMember.count({ where: { clubId: fromClubId, leftAt: null } }),
    db.clubRole.count({ where: { clubId: fromClubId } }),
    db.mergeRequest.count({ where: { clubId: fromClubId, decidedAt: null } }),
  ]);
  return { matches, events, members, roles, reviews };
}

export interface ClubMergePreview {
  from: { id: string; name: string };
  into: { id: string; name: string };
  moves: ClubMergeMoves;
}

/** The confirmation's facts: both Clubs and what moves, or why they can't be merged. */
export async function previewClubMerge(
  db: Db,
  fromClubId: string,
  intoClubId: string,
): Promise<{ preview: ClubMergePreview } | { refusal: ClubMergeRefusal }> {
  const found = await mergeableClubs(db, fromClubId, intoClubId);
  if ("refusal" in found) return { refusal: found.refusal };
  return {
    preview: {
      from: { id: found.from.id, name: found.from.name },
      into: { id: found.into.id, name: found.into.name },
      moves: await clubMergeMoves(db, fromClubId),
    },
  };
}

// ---------------------------------------------------------------------------
// The Club merge
// ---------------------------------------------------------------------------

/** Someone to email that B is now part of A. */
export interface ClubMergeEmail {
  email: string;
  fromName: string;
  intoName: string;
}

export type ClubMergeResult = { outcome: "merged"; emails: ClubMergeEmail[] } | { outcome: ClubMergeRefusal };

async function lockClubs(tx: Tx, ids: string[]) {
  // Always in the same order, so two Club merges at once can't deadlock.
  for (const id of [...ids].sort()) await tx.$queryRaw`SELECT id FROM "Club" WHERE id = ${id} FOR UPDATE`;
}

/** Moves B's Matches to A, and works their fingerprints out again with A's Club Days. */
async function moveMatches(tx: Tx, from: ClubRow, into: ClubRow) {
  const moved = await tx.match.findMany({
    where: { clubId: from.id },
    select: { id: true, matchDate: true, voidedAt: true },
  });
  if (moved.length === 0) return [];
  const ids = moved.map((m) => m.id);
  await tx.match.updateMany({ where: { id: { in: ids } }, data: { clubId: into.id } });

  const live = moved.filter((m) => !m.voidedAt);
  if (live.length === 0) return ids;
  const liveIds = live.map((m) => m.id);
  // Cleared first, so a new fingerprint never clashes with an old one about to change.
  await tx.match.updateMany({ where: { id: { in: liveIds } }, data: { fingerprint: null } });

  const [participants, games] = await Promise.all([
    tx.matchParticipant.findMany({ where: { matchId: { in: liveIds } }, select: { matchId: true, playerId: true, team: true } }),
    tx.game.findMany({ where: { matchId: { in: liveIds } }, select: { matchId: true, team1Score: true, team2Score: true } }),
  ]);
  const newFingerprints = new Map<string, string>();
  for (const m of live) {
    const own = participants.filter((p) => p.matchId === m.id);
    const team1 = own.filter((p) => p.team === 1).map((p) => p.playerId);
    const team2 = own.filter((p) => p.team === 2).map((p) => p.playerId);
    const scores = games.filter((g) => g.matchId === m.id);
    if (team1.length !== 2 || team2.length !== 2 || scores.length === 0) continue;
    newFingerprints.set(
      m.id,
      computeMatchFingerprint([team1[0], team1[1]], [team2[0], team2[1]], m.matchDate, scores, into.timeZone),
    );
  }

  // A fingerprint another live Match holds stays with it: the moved Match keeps none.
  const held = await tx.match.findMany({
    where: { fingerprint: { in: [...new Set(newFingerprints.values())] }, voidedAt: null },
    select: { fingerprint: true },
  });
  const taken = new Set(held.map((m) => m.fingerprint));
  for (const [id, fingerprint] of newFingerprints) {
    if (taken.has(fingerprint)) continue;
    taken.add(fingerprint);
    await tx.match.update({ where: { id }, data: { fingerprint } });
  }
  return ids;
}

/**
 * Moves B's Events to A. One whose Tag A already has becomes
 * "<Tag> (<B's name>)", on the moved Matches too. That can't happen while
 * Tags are unique across the app (ADR 0002), but a later release lifts it.
 */
async function moveEvents(tx: Tx, from: ClubRow, into: ClubRow, movedMatchIds: string[]) {
  const [theirs, ours] = await Promise.all([
    tx.event.findMany({ where: { clubId: from.id }, select: { id: true, name: true, nameKey: true } }),
    tx.event.findMany({ where: { clubId: into.id }, select: { nameKey: true } }),
  ]);
  const keys = new Set(ours.map((e) => e.nameKey));
  for (const event of theirs) {
    if (!keys.has(event.nameKey)) {
      await tx.event.update({ where: { id: event.id }, data: { clubId: into.id } });
      keys.add(event.nameKey);
      continue;
    }
    const name = `${event.name} (${from.name})`;
    await tx.event.update({ where: { id: event.id }, data: { clubId: into.id, name, nameKey: nameKey(name) } });
    keys.add(nameKey(name));
    if (movedMatchIds.length > 0) {
      await tx.match.updateMany({ where: { id: { in: movedMatchIds }, tag: event.name }, data: { tag: name } });
    }
  }
  return theirs.length;
}

/** Moves B's current Members and roles to A, one of each where someone is in both. */
async function movePeople(tx: Tx, from: ClubRow, into: ClubRow, now: Date) {
  const members = await tx.clubMember.findMany({ where: { clubId: from.id, leftAt: null }, select: { playerId: true } });
  for (const { playerId } of members) await makeMember(tx, into.id, playerId);
  // B's memberships end at the Club merge: they're the record of who was in B.
  await tx.clubMember.updateMany({ where: { clubId: from.id, leftAt: null }, data: { leftAt: now } });

  const roles = await tx.clubRole.findMany({
    where: { clubId: from.id },
    select: { userId: true, role: true, grantedByUserId: true },
  });
  for (const r of roles) {
    await tx.clubRole.upsert({
      where: { clubId_userId_role: { clubId: into.id, userId: r.userId, role: r.role } },
      create: { clubId: into.id, userId: r.userId, role: r.role, grantedByUserId: r.grantedByUserId },
      update: {},
    });
  }
  await tx.clubRole.deleteMany({ where: { clubId: from.id } });

  // Everyone who was in B, by Account: the Players' Accounts and the role holders.
  const players = members.length
    ? await tx.player.findMany({ where: { id: { in: members.map((m) => m.playerId) } }, select: { userId: true } })
    : [];
  const userIds = new Set([...players.map((p) => p.userId), ...roles.map((r) => r.userId)].filter((id): id is string => !!id));
  return {
    members: members.length,
    roles: roles.length,
    userIds: [...userIds],
    playerIds: members.map((m) => m.playerId),
  };
}

/**
 * Same-name Players the Club merge brought together (#87): one from each
 * Club, with the same name key, at least one of them Unclaimed. Each pair
 * becomes a merge review request for A's Admins. The Player with an Account
 * is kept; of two Unclaimed Players, the older one. A pair who played in the
 * same Match are two people, and a pair already waiting isn't asked twice.
 */
async function reviewSameNames(tx: Tx, intoClubId: string, fromB: string[], fromA: string[]) {
  if (fromB.length === 0 || fromA.length === 0) return 0;
  const players = await tx.player.findMany({
    where: { id: { in: [...new Set([...fromB, ...fromA])] }, deletedAt: null },
    select: { id: true, displayName: true, userId: true, createdAt: true },
  });
  const byId = new Map(players.map((p) => [p.id, p]));
  let asked = 0;
  for (const bId of fromB) {
    for (const aId of fromA) {
      const b = byId.get(bId);
      const a = byId.get(aId);
      if (!a || !b || a.id === b.id || nameKey(a.displayName) !== nameKey(b.displayName)) continue;
      if (a.userId && b.userId) continue; // two Claimed Players aren't offered
      const [keep, merge] = a.userId || (!b.userId && a.createdAt <= b.createdAt) ? [a, b] : [b, a];

      const shared = await tx.matchParticipant.findFirst({
        where: { playerId: keep.id, match: { participants: { some: { playerId: merge.id } } } },
        select: { matchId: true },
      });
      if (shared) continue;
      const waiting =
        (await tx.mergeRequest.count({ where: { keepPlayerId: keep.id, mergePlayerId: merge.id, decidedAt: null } })) +
        (await tx.mergeRequest.count({ where: { keepPlayerId: merge.id, mergePlayerId: keep.id, decidedAt: null } }));
      if (waiting > 0) continue;

      await tx.mergeRequest.create({
        data: {
          clubId: intoClubId,
          keepUserId: keep.userId,
          keepPlayerId: keep.id,
          mergeUserId: merge.userId,
          mergePlayerId: merge.id,
          reason: REVIEW_REASONS.clubMerge,
        },
      });
      asked++;
    }
  }
  return asked;
}

/**
 * Absorbs B into A, all in the caller's transaction. With a request, it's
 * marked accepted; any other waiting request that involves B is withdrawn.
 * Answers who to email that B is now part of A; the caller sends them once
 * the transaction is done.
 */
export async function mergeClubs(
  tx: Tx,
  change: ClubMergeChange & { requestId?: string },
  now: Date,
): Promise<ClubMergeResult> {
  const { fromClubId, intoClubId, byUserId, requestId } = change;
  await lockClubs(tx, [fromClubId, intoClubId]);
  const found = await mergeableClubs(tx, fromClubId, intoClubId);
  if ("refusal" in found) return { outcome: found.refusal };
  const { from, into } = found;

  // A's link must have a date before the Club merge: B's old link joins A
  // until A's link is replaced, which is told by that date.
  if (!into.joinTokenReplacedAt) await tx.club.update({ where: { id: into.id }, data: { joinTokenReplacedAt: now } });

  const reviews = await tx.mergeRequest.count({ where: { clubId: from.id, decidedAt: null } });
  // A's Members before the Club merge, for the same-name review afterwards.
  const alreadyInA = await tx.clubMember.findMany({ where: { clubId: into.id, leftAt: null }, select: { playerId: true } });
  const matchIds = await moveMatches(tx, from, into);
  const events = await moveEvents(tx, from, into, matchIds);
  const people = await movePeople(tx, from, into, now);
  await tx.mergeRequest.updateMany({ where: { clubId: from.id, decidedAt: null }, data: { clubId: into.id } });
  // B's unused Invites join A from now on: B is gone, so they'd stop working.
  await tx.inviteToken.updateMany({ where: { clubId: from.id, claimedAt: null }, data: { clubId: into.id } });
  // B's Honours show in A from now on (#90). Where a Player holds one in both,
  // or both Clubs have a holder of a one-holder Honour, A's stays.
  await takeBackClashes(tx, { clubId: from.id }, { clubId: into.id }, byUserId, now);
  await tx.givenBadge.updateMany({ where: { clubId: from.id }, data: { clubId: into.id } });
  const sameNames = await reviewSameNames(
    tx,
    into.id,
    people.playerIds,
    alreadyInA.map((m) => m.playerId),
  );
  const recordedTwice = await findRecordedTwice(tx, into.id);

  if (requestId) {
    await tx.clubMergeRequest.update({
      where: { id: requestId },
      data: { decidedAt: now, decidedByUserId: byUserId, outcome: "accepted" },
    });
  }
  for (const side of ["fromClubId", "intoClubId"] as const) {
    await tx.clubMergeRequest.updateMany({
      where: { [side]: from.id, decidedAt: null },
      data: { decidedAt: now, outcome: "withdrawn" },
    });
  }

  await tx.user.updateMany({ where: { openClubId: from.id }, data: { openClubId: into.id } });
  await tx.club.update({ where: { id: from.id }, data: { mergedIntoId: into.id, mergedAt: now } });

  // The Account that made it knows already.
  const others = people.userIds.filter((id) => id !== byUserId);
  const accounts = others.length
    ? await tx.user.findMany({
        where: { id: { in: others }, retiredAt: null },
        select: { id: true, email: true, guestSince: true },
      })
    : [];
  for (const a of accounts) {
    await tx.clubMergeNotice.upsert({
      where: { userId_fromClubId: { userId: a.id, fromClubId: from.id } },
      create: { userId: a.id, fromClubId: from.id, intoClubId: into.id },
      update: {},
    });
  }

  await writeAuditEvent(
    {
      entityType: "Club",
      entityId: from.id,
      actionType: "merge_club",
      adminUserId: byUserId,
      metadata: {
        fromName: from.name,
        intoClubId: into.id,
        intoName: into.name,
        matches: matchIds.length,
        events,
        members: people.members,
        roles: people.roles,
        reviews,
        sameNames,
        recordedTwice,
      },
      clubId: into.id,
    },
    tx,
  );

  return {
    outcome: "merged",
    emails: accounts.filter((a) => !isGuest(a)).map((a) => ({ email: a.email, fromName: from.name, intoName: into.name })),
  };
}

/**
 * Emails those with an email that B is now part of A, after the transaction.
 * A send that fails is logged, without the address, and doesn't undo anything.
 */
export async function emailMerged(emails: ClubMergeEmail[]): Promise<void> {
  for (const e of emails) {
    try {
      await sendClubMergedEmail(e);
    } catch (err) {
      console.error("[club merge] An email wasn't sent:", err instanceof Error ? err.message : err);
    }
  }
}

/** Emails A's Admins that B asks to merge into A. Like emailMerged, a failure is only logged. */
export async function emailAsked(db: Pick<Db, "clubRole" | "club">, fromClubId: string, intoClubId: string): Promise<void> {
  try {
    const clubs = await db.club.findMany({ where: { id: { in: [fromClubId, intoClubId] } }, select: { id: true, name: true } });
    const name = nameIn(clubs);
    for (const email of await adminEmails(db, intoClubId)) {
      await sendClubMergeRequestEmail({ email, fromName: name(fromClubId), intoName: name(intoClubId) });
    }
  } catch (err) {
    console.error("[club merge] The request email wasn't sent:", err instanceof Error ? err.message : err);
  }
}

// ---------------------------------------------------------------------------
// Requests
// ---------------------------------------------------------------------------

export type AskResult = "asked" | "already_asked" | ClubMergeRefusal;

/** An Admin of B asks to merge it into A. One waiting request per Club at a time. */
export async function askToMerge(
  tx: Tx,
  change: ClubMergeChange,
  now: Date,
): Promise<AskResult> {
  const { fromClubId, intoClubId, byUserId } = change;
  await lockClubs(tx, [fromClubId]);
  const found = await mergeableClubs(tx, fromClubId, intoClubId);
  if ("refusal" in found) return found.refusal;
  const waiting = await tx.clubMergeRequest.count({ where: { fromClubId, decidedAt: null } });
  if (waiting > 0) return "already_asked";
  await tx.clubMergeRequest.create({ data: { fromClubId, intoClubId, requestedByUserId: byUserId, createdAt: now } });
  return "asked";
}

export type AnswerResult = ClubMergeResult | { outcome: "declined" | "withdrawn" | "not_found" | "answered" };

/**
 * Answers a waiting request from the open Club: its Admins accept or decline
 * one made to it, and withdraw one it made. A request from another Club, or
 * to one, is "not_found".
 */
export async function answerMergeRequest(
  tx: Tx,
  change: { requestId: string; clubId: string; byUserId: string; action: "accept" | "decline" | "withdraw" },
  now: Date,
): Promise<AnswerResult> {
  const { requestId, clubId, byUserId, action } = change;
  const request = await tx.clubMergeRequest.findUnique({ where: { id: requestId } });
  const ours = action === "withdraw" ? request?.fromClubId === clubId : request?.intoClubId === clubId;
  if (!request || !ours) return { outcome: "not_found" };
  if (request.decidedAt) return { outcome: "answered" };

  if (action === "accept") {
    return mergeClubs(tx, { fromClubId: request.fromClubId, intoClubId: request.intoClubId, byUserId, requestId }, now);
  }
  const outcome = action === "decline" ? "declined" : "withdrawn";
  const { count } = await tx.clubMergeRequest.updateMany({
    where: { id: requestId, decidedAt: null },
    data: { decidedAt: now, decidedByUserId: byUserId, outcome },
  });
  return { outcome: count === 1 ? outcome : "answered" };
}

/** A waiting request, as the Club screen shows it. */
export interface WaitingMerge {
  id: string;
  createdAt: Date;
  /** The other Club. */
  club: { id: string; name: string };
  /** Who asked, by name. */
  requestedBy: string;
}

export interface ClubMergeState {
  /** A Guest can't ask for, accept or make a Club merge. */
  emailNeeded: boolean;
  /** This Club's own waiting request, to merge into another. */
  asked: WaitingMerge | null;
  /** Requests waiting for this Club's answer, with what each would move. */
  incoming: (WaitingMerge & { moves: ClubMergeMoves })[];
  /** Clubs this one can merge into directly: others this Account is an Admin of, or every open Club for the Vector Team. */
  directTargets: { id: string; name: string }[];
}

/** Everything about Club merges the open Club's screen shows its Admin. */
export async function clubMergeState(db: Db, clubId: string, userId: string): Promise<ClubMergeState> {
  const [account, asked, incoming, roles] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { guestSince: true, vectorTeamSince: true } }),
    db.clubMergeRequest.findFirst({ where: { fromClubId: clubId, decidedAt: null } }),
    db.clubMergeRequest.findMany({ where: { intoClubId: clubId, decidedAt: null } }),
    db.clubRole.findMany({ where: { userId, role: "admin" }, select: { clubId: true } }),
  ]);
  const requests = [...(asked ? [asked] : []), ...incoming];
  const vectorTeam = account?.vectorTeamSince != null;
  const clubIds = [...new Set([...requests.flatMap((r) => [r.fromClubId, r.intoClubId]), ...roles.map((r) => r.clubId)])];
  const select = { id: true, name: true, deletedAt: true, mergedIntoId: true, closedAt: true, createdAt: true } as const;
  const [named, everyOpen, people] = await Promise.all([
    clubIds.length ? db.club.findMany({ where: { id: { in: clubIds } }, select }) : [],
    vectorTeam ? db.club.findMany({ where: CLUB_NOT_GONE, select }) : [],
    requests.length
      ? db.user.findMany({ where: { id: { in: requests.map((r) => r.requestedByUserId) } }, select: { id: true, displayName: true } })
      : [],
  ]);
  const clubs = [...named, ...everyOpen.filter((c) => !named.some((n) => n.id === c.id))];
  const nameOf = nameIn(clubs);
  const clubOf = (id: string) => ({ id, name: nameOf(id) });
  const waiting = (r: (typeof requests)[number], other: string): WaitingMerge => ({
    id: r.id,
    createdAt: r.createdAt,
    club: clubOf(other),
    requestedBy: people.find((p) => p.id === r.requestedByUserId)?.displayName ?? "",
  });

  return {
    emailNeeded: !account || isGuest(account),
    asked: asked ? waiting(asked, asked.intoClubId) : null,
    incoming: await Promise.all(
      incoming.map(async (r) => ({ ...waiting(r, r.fromClubId), moves: await clubMergeMoves(db, r.fromClubId) })),
    ),
    directTargets: clubs
      .filter((c) => c.id !== clubId && (vectorTeam || roles.some((r) => r.clubId === c.id)) && !isClubGone(c) && !c.closedAt)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map(({ id, name }) => ({ id, name })),
  };
}

// ---------------------------------------------------------------------------
// The notice for B's Members
// ---------------------------------------------------------------------------

/** "<B> is now part of <A>", once, for an Account that was in B. */
export interface ClubMergeNoticeToShow {
  fromName: string;
  intoName: string;
}

export async function unseenMergeNotices(
  db: Pick<Db, "clubMergeNotice" | "club">,
  userId: string,
): Promise<ClubMergeNoticeToShow[]> {
  const notices = await db.clubMergeNotice.findMany({ where: { userId, seenAt: null } });
  if (notices.length === 0) return [];
  const clubs = await db.club.findMany({
    where: { id: { in: [...new Set(notices.flatMap((n) => [n.fromClubId, n.intoClubId]))] } },
    select: { id: true, name: true },
  });
  const name = (id: string) => clubs.find((c) => c.id === id)?.name ?? "";
  return notices.map((n) => ({ fromName: name(n.fromClubId), intoName: name(n.intoClubId) }));
}

/** The notices have been shown: they aren't shown again. */
export async function markMergeNoticesSeen(db: Pick<Db, "clubMergeNotice">, userId: string, now: Date) {
  await db.clubMergeNotice.updateMany({ where: { userId, seenAt: null }, data: { seenAt: now } });
}
