import crypto from "crypto";
import { type NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { environment } from "@/lib/environment";
import { sendInviteEmail } from "@/lib/email";
import { isGuest } from "@/lib/guests";
import { writeAuditEvent } from "@/lib/services/audit";
import { canRecordForOthers } from "@/lib/services/club-roles";
import { openClubIdOf } from "@/lib/services/open-club";

// ---------------------------------------------------------------------------
// POST /api/invite { playerId, email? }
// Creates an Invite for an Unclaimed Player (#66), returning { token, url }.
// Whoever makes it vouches for the person it's for, so they must know the
// Player: they played a Match with them, recorded a Match they're in, or are
// an Admin or Scorekeeper. A Guest never can. The email is optional.
// It's made in the inviter's open Club, for one of its Members, and all of
// that is within the Club: claiming the Invite makes you a Member of it.
// ---------------------------------------------------------------------------

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const { playerId, email } = body as { playerId?: string; email?: string };
  if (!playerId) {
    return NextResponse.json({ error: "playerId is required" }, { status: 400 });
  }

  try {
    // Look up the shadow player
    const targetPlayer = await prisma.player.findUnique({ where: { id: playerId } });
    if (!targetPlayer || targetPlayer.deletedAt) {
      return NextResponse.json({ error: "Player not found" }, { status: 404 });
    }
    if (targetPlayer.userId !== null || targetPlayer.claimed) {
      return NextResponse.json(
        { error: "This player has already claimed their profile." },
        { status: 400 },
      );
    }

    const inviter = await prisma.user.findUnique({ where: { id: session.user.id } });
    if (!inviter) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    // A Guest can't vouch for anyone (#60).
    if (isGuest(inviter)) {
      return NextResponse.json(
        { error: "A Guest can't send Invites until they add an email." },
        { status: 403 },
      );
    }
    const clubId = await openClubIdOf(prisma, inviter.id);
    const member = await prisma.clubMember.findFirst({ where: { clubId, playerId, leftAt: null }, select: { playerId: true } });
    if (!member) {
      return NextResponse.json({ error: "You can send an Invite only for a Player in this Club. To bring someone new in, share the Club's Join link." }, { status: 403 });
    }
    if (!(await knowsPlayer(inviter, playerId, clubId))) {
      return NextResponse.json(
        { error: "You can send an Invite for someone you played with or recorded in a Match." },
        { status: 403 },
      );
    }

    // Generate token
    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days

    await prisma.inviteToken.create({
      data: {
        tokenHash,
        playerId,
        invitedByUserId: session.user.id,
        invitedEmail: email ?? null,
        clubId,
        expiresAt,
      },
    });

    // Write audit event
    await writeAuditEvent(
      {
        entityType: "Player",
        entityId: playerId,
        actionType: "send_invite",
        adminUserId: undefined,
        metadata: { invitedByUserId: session.user.id },
      },
      prisma,
    );

    const baseUrl = environment.baseUrl;
    const url = `/invite/${rawToken}`;

    // Optionally send email
    if (email) {
      try {
        const matchCount = await prisma.matchParticipant.count({
          where: { playerId, match: { voidedAt: null } },
        });
        await sendInviteEmail(
          email,
          inviter.displayName,
          targetPlayer.displayName,
          matchCount,
          `${baseUrl}${url}`,
        );
      } catch (err) {
        console.error("[POST /api/invite] Failed to send invite email:", err);
        // Don't fail the whole request if email fails
      }
    }

    return NextResponse.json({ token: rawToken, url });
  } catch (error) {
    console.error("[POST /api/invite] Error:", error);
    return NextResponse.json({ error: "Failed to create invite" }, { status: 500 });
  }
}

/**
 * Whether this Account can vouch for a Member of the Club: it is the Club's
 * Admin or Scorekeeper, or recorded or played in a Match there with them that
 * isn't Void.
 */
async function knowsPlayer(inviter: { id: string }, playerId: string, clubId: string): Promise<boolean> {
  if (await canRecordForOthers(prisma, inviter.id, clubId)) return true;

  const recorded = await prisma.match.findFirst({
    where: { enteredByUserId: inviter.id, clubId, voidedAt: null, participants: { some: { playerId } } },
    select: { id: true },
  });
  if (recorded) return true;

  const own = await prisma.player.findFirst({ where: { userId: inviter.id, deletedAt: null }, select: { id: true } });
  if (!own) return false;
  const played = await prisma.matchParticipant.findFirst({
    where: { playerId: own.id, match: { clubId, voidedAt: null, participants: { some: { playerId } } } },
    select: { id: true },
  });
  return Boolean(played);
}
