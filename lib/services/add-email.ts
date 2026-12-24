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
// In every case but the first the Guest is retired, its recorded Matches get
// the Account as their Recorder, and the phone signs into the Account.

import { prisma } from "@/lib/db";
import { isUndeliverableEmail } from "@/lib/guests";
import { writeAuditEvent } from "@/lib/services/audit";
import { REVIEW_REASONS, requestMergeReview } from "@/lib/services/merge-requests";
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
      /** After a merge, the Account is told: "Not you? Tell us." */
      mergeNotice?: { email: string; keptName: string; mergedName: string };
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
        data: { email, emailVerifiedAt: new Date(), guestSince: null, deviceSecretHash: null },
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

/** The email already has an Account: the Guest's work joins it. */
async function joinAccount(guestId: string, account: AccountRow): Promise<AddEmailResult> {
  if (account.guestSince || account.retiredAt) {
    return { ok: false, message: "That email can't be added. Try another." };
  }

  const [guestPlayer, accountPlayer, recorded] = await Promise.all([
    prisma.player.findFirst({ where: { userId: guestId, deletedAt: null } }),
    prisma.player.findFirst({ where: { userId: account.id, deletedAt: null } }),
    prisma.match.count({ where: { enteredByUserId: guestId } }),
  ]);
  const done = (outcome: AddEmailOutcome, message: string, extra: Partial<AddEmailResult> = {}) =>
    retireGuest(guestId, account.id).then(
      (): AddEmailResult => ({ ok: true, outcome, message, signInEmail: account.email, ...extra }),
    );
  const ALREADY = "This email already has an Account";

  // The Account has no Player: the Guest's becomes its Player.
  if (!accountPlayer) {
    if (!guestPlayer) return done("signed_in", `${ALREADY}, so you're now signed in to it.`);
    const { count } = await prisma.player.updateMany({
      where: { id: guestPlayer.id, userId: guestId, deletedAt: null },
      data: { userId: account.id },
    });
    if (count === 0) return NO_LONGER_A_GUEST;
    return done(
      "player_moved",
      `${ALREADY}, so ${guestPlayer.displayName} is now its Player and you're signed in to it.`,
    );
  }

  const guestHistory = guestPlayer ? await prisma.matchParticipant.count({ where: { playerId: guestPlayer.id } }) : 0;

  // Nothing to keep: the phone simply signs in to the Account. The empty
  // Player goes, its Club memberships passing to the Account's Player.
  if (!guestPlayer || (guestHistory === 0 && recorded === 0)) {
    if (guestPlayer) await mergePlayers(accountPlayer.id, guestPlayer.id);
    return done("signed_in", `${ALREADY}, so you're now signed in to it.`);
  }

  const invite = await prisma.inviteToken.findFirst({
    where: { playerId: guestPlayer.id, claimedByUserId: guestId, claimedAt: { not: null } },
    select: { id: true },
  });
  const review = (reason: string) =>
    requestMergeReview({
      keepUserId: account.id,
      keepPlayerId: accountPlayer.id,
      mergeUserId: guestId,
      mergePlayerId: guestPlayer.id,
      inviteClaimed: invite !== null,
      reason,
    });
  const meanwhile = "Meanwhile you're signed in to your Account.";

  // Two real histories are never joined without an Admin.
  if (invite) {
    const accountHistory = await prisma.matchParticipant.count({ where: { playerId: accountPlayer.id } });
    if (accountHistory > 0) {
      await review(REVIEW_REASONS.guestInviteClaimed);
      return done(
        "review",
        `${ALREADY}, and its Player, ${accountPlayer.displayName}, has Matches. An Admin will check whether ${guestPlayer.displayName} is also you before anything is merged. ${meanwhile}`,
      );
    }
  }

  const merged = await mergePlayers(accountPlayer.id, guestPlayer.id);
  if (!merged.ok && merged.reason === "shared_match") {
    await review(REVIEW_REASONS.guestSharedMatch);
    return done(
      "review",
      `${ALREADY}. ${guestPlayer.displayName} and ${accountPlayer.displayName} played in the same Match, so an Admin will check before they're merged. ${meanwhile}`,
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
  return done(
    "merged",
    `${ALREADY}, so your Matches as ${guestPlayer.displayName} are now ${accountPlayer.displayName}'s, and you're signed in to it.`,
    { mergeNotice: { email: account.email, keptName: accountPlayer.displayName, mergedName: merged.mergedName } },
  );
}

/**
 * The Guest's work now belongs to the Account: the Matches it recorded get
 * the Account as their Recorder, and the Guest can't be signed in to again.
 */
async function retireGuest(guestId: string, accountId: string): Promise<void> {
  await prisma.$transaction([
    prisma.match.updateMany({ where: { enteredByUserId: guestId }, data: { enteredByUserId: accountId } }),
    prisma.user.update({ where: { id: guestId }, data: { retiredAt: new Date(), deviceSecretHash: null } }),
  ]);
}
