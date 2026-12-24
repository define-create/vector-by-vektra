import crypto from "crypto";
import { type NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { writeAuditEvent } from "@/lib/services/audit";
import { sendInviteClaimedEmail } from "@/lib/email";
import { REVIEW_REASONS, requestMergeReview } from "@/lib/services/merge-requests";
import { mergePlayers } from "@/lib/services/merge-players";

// ---------------------------------------------------------------------------
// POST /api/invite/[token]/claim
// Opening an Invite while signed in. An Account without a Player claims the
// Invite's Player. An Account with a Player gets the Invite's Player merged
// into it through the Merge service, or a merge review request when the two
// played in the same Match (#68), which leaves the Invite unused. Nobody
// claims with an Invite they made.
// ---------------------------------------------------------------------------

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const userId = session.user.id;

  const { token } = await params;
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

  const invite = await prisma.inviteToken.findUnique({
    where: { tokenHash },
    include: { player: true, invitedBy: true },
  });
  if (!invite) {
    return NextResponse.json({ error: "Invalid invite link." }, { status: 404 });
  }
  if (invite.claimedAt) {
    return NextResponse.json({ error: "This invite has already been used." }, { status: 409 });
  }
  if (invite.expiresAt < new Date()) {
    return NextResponse.json({ error: "This invite link has expired." }, { status: 400 });
  }
  if (invite.invitedByUserId === userId) {
    return NextResponse.json(
      { error: "You made this Invite, so you can't claim with it. Send it to the person it's for." },
      { status: 403 },
    );
  }

  const invited = invite.player;
  if (invited.userId !== null || invited.claimed || invited.deletedAt) {
    return NextResponse.json({ error: "This Player has already been claimed." }, { status: 409 });
  }

  // The Invite is used first, and only once: of two opened at the same moment,
  // only one goes on. Anything refused after this hands it back.
  const used = await prisma.inviteToken.updateMany({
    where: { id: invite.id, claimedAt: null },
    data: { claimedAt: new Date(), claimedByUserId: userId },
  });
  if (used.count === 0) {
    return NextResponse.json({ error: "This invite has already been used." }, { status: 409 });
  }
  const handBack = () =>
    prisma.inviteToken.updateMany({
      where: { id: invite.id, claimedByUserId: userId },
      data: { claimedAt: null, claimedByUserId: null },
    });

  try {
    const own = await prisma.player.findFirst({ where: { userId, deletedAt: null } });
    const answer = own ? await mergeInto(own, invited.id, invite.id, userId) : await claim(invited.id, invite.id, userId);
    if (!answer.ok) {
      await handBack();
      return NextResponse.json({ error: answer.error }, { status: 409 });
    }

    if (answer.outcome === "review") {
      // Nothing was claimed: if an Admin declines, the Invite still works.
      await handBack();
    } else {
      sendInviteClaimedEmail(invite.invitedBy.email, invite.invitedBy.displayName, invited.displayName).catch((err) =>
        console.error("[claim invite] Failed to send claimed email:", err),
      );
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

type Answer =
  | { ok: true; outcome: "claimed" | "merged" | "review"; message?: string }
  | { ok: false; error: string };

/** An Account without a Player: the Invite's Player becomes its Player. */
async function claim(playerId: string, inviteId: string, userId: string): Promise<Answer> {
  const { count } = await prisma.player.updateMany({
    where: { id: playerId, userId: null, deletedAt: null },
    data: { userId, claimed: true, claimedAt: new Date(), trustTier: "verified_email" },
  });
  if (count === 0) return { ok: false, error: "This Player has already been claimed." };

  await writeAuditEvent(
    {
      entityType: "Player",
      entityId: playerId,
      actionType: "claim_via_invite",
      metadata: { claimedByUserId: userId, inviteTokenId: inviteId },
    },
    prisma,
  );
  return { ok: true, outcome: "claimed" };
}

/**
 * An Account with a Player (#68): the Invite's Player is merged into it, so
 * a history that exists twice ends up in one place. Two Players in the same
 * Match can't be one, so an Admin decides those.
 */
async function mergeInto(
  own: { id: string },
  invitedId: string,
  inviteId: string,
  userId: string,
): Promise<Answer> {
  const merged = await mergePlayers(own.id, invitedId);
  if (merged.ok) {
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
