import crypto from "crypto";
import { type NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { GUEST_COOKIE, guestCookieOptions } from "@/lib/guests";
import { writeAuditEvent } from "@/lib/services/audit";
import { sendInviteClaimedEmail } from "@/lib/email";
import { INVITE_REFUSALS, isTaken } from "@/lib/invites";
import { createGuestForInvite, inviteClubOf, makeMember } from "@/lib/services/joining";
import { checkGuestSecret } from "@/lib/services/sign-in";
import { REVIEW_REASONS, requestMergeReview } from "@/lib/services/merge-requests";
import { mergePlayers } from "@/lib/services/merge-players";

// ---------------------------------------------------------------------------
// POST /api/invite/[token]/claim
// Opening an Invite. Public, and limited per IP in the proxy.
//   signed out     a Guest is made that owns the Invite's Player (#67), and
//                  the phone gets its secret in a cookie: { outcome: "guest" }.
//                  The page then signs in as the Guest. A phone whose Guest
//                  still works signs back in first, so this refuses it.
//   no Player      the Account claims the Invite's Player.
//   a Player       the Invite's Player is merged into it through the Merge
//                  service, or a merge review request is made when the two
//                  played in the same Match (#68), which leaves the Invite
//                  unused.
// A claimed Player becomes a Member of the Invite's Club (#66), the one it was
// made in, which opens; an Invite made before Clubs is the Founders Club's.
// One whose Club is gone, or whose Player was removed from it, no longer works.
// Nobody claims with an Invite they made.
// ---------------------------------------------------------------------------

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

  const invite = await prisma.inviteToken.findUnique({
    where: { tokenHash },
    include: { player: true, invitedBy: true },
  });
  if (!invite) {
    return NextResponse.json({ error: INVITE_REFUSALS.unknown }, { status: 404 });
  }
  const inviterName = invite.invitedBy.displayName;
  if (invite.claimedAt) {
    return NextResponse.json({ error: INVITE_REFUSALS.used(inviterName) }, { status: 409 });
  }
  if (invite.expiresAt < new Date()) {
    return NextResponse.json({ error: INVITE_REFUSALS.expired(inviterName) }, { status: 400 });
  }
  if (isTaken(invite.player)) {
    return NextResponse.json({ error: INVITE_REFUSALS.claimed }, { status: 409 });
  }
  const clubId = await inviteClubOf(prisma, invite);
  if (!clubId) return NextResponse.json({ error: INVITE_REFUSALS.unknown }, { status: 404 });

  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return openAsNewcomer(req, invite, clubId);
  const userId = session.user.id;

  if (invite.invitedByUserId === userId) {
    return NextResponse.json(
      { error: "You made this Invite, so you can't claim with it. Send it to the person it's for." },
      { status: 403 },
    );
  }

  const invited = invite.player;

  // The Invite is used first, and only once: of two opened at the same moment,
  // only one goes on. Anything refused after this hands it back.
  const used = await prisma.inviteToken.updateMany({
    where: { id: invite.id, claimedAt: null },
    data: { claimedAt: new Date(), claimedByUserId: userId },
  });
  if (used.count === 0) {
    return NextResponse.json({ error: INVITE_REFUSALS.used(inviterName) }, { status: 409 });
  }
  const handBack = () =>
    prisma.inviteToken.updateMany({
      where: { id: invite.id, claimedByUserId: userId },
      data: { claimedAt: null, claimedByUserId: null },
    });

  try {
    const own = await prisma.player.findFirst({ where: { userId, deletedAt: null } });
    const using: InviteUse = { playerId: invited.id, inviteId: invite.id, userId, clubId };
    const answer = own ? await mergeInto(own, using) : await claim(using);
    if (!answer.ok) {
      await handBack();
      return NextResponse.json({ error: answer.error }, { status: 409 });
    }

    if (answer.outcome === "review") {
      // Nothing was claimed: if an Admin declines, the Invite still works.
      await handBack();
    } else {
      tellInviter(invite, invited.displayName);
    }
    revalidateTag("command", "default");
    revalidateTag("command-data", "default");
    const { ok, outcome, message } = answer;
    return NextResponse.json(message ? { ok, outcome, message } : { ok, outcome });
  } catch (error) {
    console.error("[POST /api/invite/[token]/claim] Error:", error);
    await handBack().catch(() => {});
    return NextResponse.json({ error: "That didn't work. Please try again." }, { status: 500 });
  }
}

/** The Invite with its Player and whoever made it, as the route reads it. */
type InviteWithPeople = {
  id: string;
  player: { id: string; displayName: string; userId: string | null; claimed: boolean; deletedAt: Date | null };
  invitedBy: { email: string; displayName: string };
};

/** Whoever made the Invite hears that it was used, as before. */
function tellInviter(invite: InviteWithPeople, playerName: string) {
  sendInviteClaimedEmail(invite.invitedBy.email, invite.invitedBy.displayName, playerName).catch((err) =>
    console.error("[claim invite] Failed to send claimed email:", err),
  );
}

/**
 * Nobody signed in (#67): a Guest is made that owns the Invite's Player, and
 * the phone gets the Guest's secret.
 */
async function openAsNewcomer(req: NextRequest, invite: InviteWithPeople, clubId: string): Promise<NextResponse> {
  // This phone's Guest still works: it signs back in, not a second Guest (#60).
  const deviceSecret = req.cookies.get(GUEST_COOKIE)?.value;
  if (deviceSecret && (await checkGuestSecret(deviceSecret))) {
    return NextResponse.json({ error: "You're already in as a Guest on this phone. Reload to sign back in." }, { status: 409 });
  }

  const { player } = invite;
  try {
    const made = await createGuestForInvite(invite, clubId, new Date());
    if (!made.ok) {
      const error = made.refusal === "used" ? INVITE_REFUSALS.used(invite.invitedBy.displayName) : INVITE_REFUSALS.claimed;
      return NextResponse.json({ error }, { status: 409 });
    }

    tellInviter(invite, player.displayName);
    revalidateTag("command", "default");
    revalidateTag("command-data", "default");
    const res = NextResponse.json({ ok: true, outcome: "guest" });
    res.cookies.set(GUEST_COOKIE, made.secret, guestCookieOptions);
    return res;
  } catch (error) {
    console.error("[POST /api/invite/[token]/claim] Error:", error);
    return NextResponse.json({ error: "That didn't work. Please try again." }, { status: 500 });
  }
}

/** An Invite being used: its Player, the Invite, the Account using it and the Invite's Club. */
interface InviteUse {
  playerId: string;
  inviteId: string;
  userId: string;
  clubId: string;
}

type Answer =
  | { ok: true; outcome: "claimed" | "merged" | "review"; message?: string }
  | { ok: false; error: string };

/** An Account without a Player: the Invite's Player becomes its Player, a Member of the Invite's Club. */
async function claim({ playerId, inviteId, userId, clubId }: InviteUse): Promise<Answer> {
  // The Claim and the Player's membership in the Invite's Club (#66) happen together or not at all.
  const claimed = await prisma.$transaction(async (tx) => {
    const { count } = await tx.player.updateMany({
      where: { id: playerId, userId: null, deletedAt: null },
      data: { userId, claimed: true, claimedAt: new Date(), trustTier: "verified_email" },
    });
    if (count === 0) return false;

    await makeMember(tx, clubId, playerId);
    await tx.user.update({ where: { id: userId }, data: { openClubId: clubId } });
    await writeAuditEvent(
      {
        entityType: "Player",
        entityId: playerId,
        actionType: "claim_via_invite",
        metadata: { claimedByUserId: userId, inviteTokenId: inviteId },
      },
      tx,
    );
    return true;
  });
  if (!claimed) return { ok: false, error: INVITE_REFUSALS.claimed };
  return { ok: true, outcome: "claimed" };
}

/**
 * An Account with a Player (#68): the Invite's Player is merged into it, so
 * a history that exists twice ends up in one place. Two Players in the same
 * Match can't be one, so an Admin decides those.
 */
async function mergeInto(own: { id: string }, { playerId: invitedId, inviteId, userId, clubId }: InviteUse): Promise<Answer> {
  const merged = await mergePlayers(own.id, invitedId);
  if (merged.ok) {
    // The merge carries the Invite's Player's memberships over, and the
    // Invite's Club opens. The merge is done either way, so a failure here is
    // only logged, never handed back.
    await makeMember(prisma, clubId, own.id)
      .then(() => prisma.user.update({ where: { id: userId }, data: { openClubId: clubId } }))
      .catch((err) => console.error("[claim invite] Failed to make the Player a Member and open the Club:", err));
    await writeAuditEvent(
      {
        entityType: "Player",
        entityId: own.id,
        actionType: "merge_player",
        metadata: { keepId: own.id, mergeId: invitedId, mergeDisplayName: merged.mergedName, inviteTokenId: inviteId },
      },
      prisma,
    );
    return { ok: true, outcome: "merged", message: `${merged.mergedName}'s Matches are now part of your history.` };
  }
  if (merged.reason !== "shared_match") return { ok: false, error: merged.message };

  const invited = await prisma.player.findUnique({ where: { id: invitedId }, select: { displayName: true } });
  await requestMergeReview({
    keepUserId: userId,
    keepPlayerId: own.id,
    mergeUserId: null,
    mergePlayerId: invitedId,
    inviteClaimed: false,
    reason: REVIEW_REASONS.inviteSharedMatch,
  });
  return {
    ok: true,
    outcome: "review",
    message: `You and ${invited?.displayName ?? "that Player"} played in the same Match, so an Admin will check before anything is merged.`,
  };
}
