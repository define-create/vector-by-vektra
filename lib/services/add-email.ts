// Adding an email to a Guest (#63, #65). Runs once a code has proved the
// email is theirs, and decides what that email means for the Guest:
//
//   1. No Account has it: the Guest becomes an ordinary Account.
//   2. The Account has no Player: the Guest's Player becomes its Player.
//   3. The Guest has no history and recorded nothing: the phone signs into
//      the Account.
//   4. The Guest claimed a Player with an Invite, and the Account's Player has
//      history: an Admin decides (a merge review request).
//   5. Otherwise the Guest's Player is merged into the Account's, or an Admin
//      decides if the two played in the same Match.
//
// In every case but the first the Guest is retired and the phone signs into
// the Account. Its recorded Matches get the Account as their Recorder, or,
// when an Admin decides, once they approve. After a Player with Matches joins
// the Account, its email is told.

import { prisma } from "@/lib/db";
import { isUndeliverableEmail } from "@/lib/guests";
import { writeAuditEvent } from "@/lib/services/audit";
import type { MergeNotice } from "@/lib/email";
import { REVIEW_REASONS, requestMergeReview, type ReviewReason } from "@/lib/services/merge-requests";
import { mergePlayers } from "@/lib/services/merge-players";
import { isUniqueClash } from "@/lib/services/new-accounts";
import { normaliseEmail } from "@/lib/services/sign-in";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** An email a Guest can add: a real address, never a placeholder. */
export function isAddableEmail(email: string): boolean {
  return EMAIL.test(email) && !isUndeliverableEmail(email);
}

/** The Account, if it's a Guest still in use; null otherwise. */
export async function liveGuest(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  return user && user.guestSince && !user.retiredAt ? user : null;
}

export type AddEmailOutcome = "added" | "player_moved" | "signed_in" | "merged" | "review";

export type AddEmailResult =
  | {
      ok: true;
      outcome: AddEmailOutcome;
      message: string;
      /** The Account the phone signs in to now. */
      signInEmail: string;
      /** After a phone's Matches join the Account, it's told: "Not you? Tell us." */
      mergeNotice?: MergeNotice;
    }
  | { ok: false; message: string };

const NO_LONGER_A_GUEST: AddEmailResult = {
  ok: false,
  message: "This phone's Guest has already been moved to an Account. Sign in with your email.",
};

export async function addEmailToGuest(guestId: string, rawEmail: string): Promise<AddEmailResult> {
  const email = normaliseEmail(rawEmail);

  // Twice at most: someone may make an Account with this email in between.
  for (let attempt = 0; attempt < 2; attempt++) {
    const guest = await liveGuest(guestId);
    if (!guest) return NO_LONGER_A_GUEST;

    const account = await prisma.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" }, id: { not: guestId } },
      orderBy: { createdAt: "asc" },
    });
    if (account) return joinAccount(guestId, account);

    try {
      const { count } = await prisma.user.updateMany({
        where: { id: guestId, guestSince: { not: null }, retiredAt: null },
        // guestUntil keeps it out of the Founders Honour's date rule (#91).
        data: { email, emailVerifiedAt: new Date(), guestSince: null, guestUntil: new Date(), deviceSecretHash: null },
      });
      if (count === 0) return NO_LONGER_A_GUEST;
      return {
        ok: true,
        outcome: "added",
        message: "Your email is added. Sign in with it on any phone or computer.",
        signInEmail: email,
      };
    } catch (err) {
      if (!isUniqueClash(err)) throw err;
    }
  }
  return { ok: false, message: "Something went wrong. Please try again." };
}

type AccountRow = { id: string; email: string; guestSince: Date | null; retiredAt: Date | null };

/**
 * The email already has an Account: the Guest's work joins it. The Guest is
 * claimed first, so of two codes checked at once only one moves its work;
 * if the move is refused or fails, the Guest is handed back unchanged.
 */
async function joinAccount(guestId: string, account: AccountRow): Promise<AddEmailResult> {
  if (account.guestSince || account.retiredAt) {
    return { ok: false, message: "That email can't be added. Try another." };
  }

  const claimed = await prisma.user.updateMany({
    where: { id: guestId, guestSince: { not: null }, retiredAt: null },
    data: { retiredAt: new Date() },
  });
  if (claimed.count === 0) return NO_LONGER_A_GUEST;
  const handBack = () => prisma.user.update({ where: { id: guestId }, data: { retiredAt: null } });

  let result: AddEmailResult;
  try {
    result = await moveGuestWork(guestId, account);
  } catch (err) {
    await handBack();
    throw err;
  }
  if (!result.ok) {
    await handBack();
    return result;
  }

  // The Guest's phone can't sign back in to it. The Matches it recorded get
  // the Account as their Recorder, unless an Admin is still to decide: then
  // Approve gives them.
  await prisma.$transaction([
    ...(result.outcome === "review"
      ? []
      : [prisma.match.updateMany({ where: { enteredByUserId: guestId }, data: { enteredByUserId: account.id } })]),
    prisma.user.update({ where: { id: guestId }, data: { deviceSecretHash: null } }),
  ]);
  return result;
}

const ALREADY_HAS_ONE = "This email already has an Account";
const MEANWHILE = "Meanwhile you're signed in to your Account.";

/** Moves the Guest's Player to the Account, as the cases at the top say. */
async function moveGuestWork(guestId: string, account: AccountRow): Promise<AddEmailResult> {
  // Whoever made an Invite could open it signed out, as a Guest, then add
  // their own email: nobody would have vouched for that Claim (#66, #67).
  const selfMade = await prisma.inviteToken.findFirst({
    where: { claimedByUserId: guestId, invitedByUserId: account.id, claimedAt: { not: null } },
    select: { id: true },
  });
  if (selfMade) {
    return { ok: false, message: "Your Account made the Invite this Player came from, so it can't join your Account. Ask an Admin." };
  }

  const [guestPlayer, accountPlayer, recorded] = await Promise.all([
    prisma.player.findFirst({ where: { userId: guestId, deletedAt: null } }),
    prisma.player.findFirst({ where: { userId: account.id, deletedAt: null } }),
    prisma.match.count({ where: { enteredByUserId: guestId } }),
  ]);
  const guestHistory = guestPlayer ? await prisma.matchParticipant.count({ where: { playerId: guestPlayer.id } }) : 0;
  const answer = (outcome: AddEmailOutcome, message: string, mergeNotice?: MergeNotice): AddEmailResult => ({
    ok: true,
    outcome,
    message,
    signInEmail: account.email,
    ...(mergeNotice && { mergeNotice }),
  });
  const signedIn = () => answer("signed_in", `${ALREADY_HAS_ONE}, so you're now signed in to it.`);

  // The Account has no Player: the Guest's becomes its Player.
  if (!accountPlayer) {
    if (!guestPlayer) return signedIn();
    const { count } = await prisma.player.updateMany({
      where: { id: guestPlayer.id, userId: guestId, deletedAt: null },
      data: { userId: account.id },
    });
    if (count === 0) return NO_LONGER_A_GUEST;
    const name = guestPlayer.displayName;
    return answer(
      "player_moved",
      `${ALREADY_HAS_ONE}, so ${name} is now its Player and you're signed in to it.`,
      guestHistory > 0 ? { email: account.email, keptName: name, mergedName: name } : undefined,
    );
  }

  // Nothing to keep: the phone simply signs in to the Account. The empty
  // Player goes, its Club memberships passing to the Account's Player.
  if (!guestPlayer || (guestHistory === 0 && recorded === 0)) {
    if (guestPlayer) {
      const merged = await mergePlayers(accountPlayer.id, guestPlayer.id);
      if (!merged.ok) return { ok: false, message: merged.message };
    }
    return signedIn();
  }

  // An Invite the Guest claimed: its Player is in the Guest's, by Claim or Merge.
  const invite = await prisma.inviteToken.findFirst({
    where: { claimedByUserId: guestId, claimedAt: { not: null } },
    select: { id: true },
  });
  const review = (reason: ReviewReason) =>
    requestMergeReview({
      keepUserId: account.id,
      keepPlayerId: accountPlayer.id,
      mergeUserId: guestId,
      mergePlayerId: guestPlayer.id,
      inviteClaimed: invite !== null,
      reason,
    });

  // Two real histories are never joined without an Admin.
  if (invite) {
    const accountHistory = await prisma.matchParticipant.count({ where: { playerId: accountPlayer.id } });
    if (accountHistory > 0) {
      await review(REVIEW_REASONS.guestInviteClaimed);
      return answer(
        "review",
        `${ALREADY_HAS_ONE}, and its Player, ${accountPlayer.displayName}, has Matches. An Admin will check whether ${guestPlayer.displayName} is also you before anything is merged. ${MEANWHILE}`,
      );
    }
  }

  const merged = await mergePlayers(accountPlayer.id, guestPlayer.id);
  if (!merged.ok && merged.reason === "shared_match") {
    await review(REVIEW_REASONS.guestSharedMatch);
    return answer(
      "review",
      `${ALREADY_HAS_ONE}. ${guestPlayer.displayName} and ${accountPlayer.displayName} played in the same Match, so an Admin will check before they're merged. ${MEANWHILE}`,
    );
  }
  if (!merged.ok) return { ok: false, message: merged.message };

  await writeAuditEvent(
    {
      entityType: "Player",
      entityId: accountPlayer.id,
      actionType: "merge_player",
      metadata: {
        keepId: accountPlayer.id,
        mergeId: guestPlayer.id,
        mergeDisplayName: merged.mergedName,
        guestUserId: guestId,
      },
    },
    prisma,
  );
  return answer(
    "merged",
    `${ALREADY_HAS_ONE}, so your Matches as ${guestPlayer.displayName} are now ${accountPlayer.displayName}'s, and you're signed in to it.`,
    { email: account.email, keptName: accountPlayer.displayName, mergedName: merged.mergedName },
  );
}
