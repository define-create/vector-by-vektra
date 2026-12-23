// Joining a Club with its link (#59, #60).

import { prisma } from "@/lib/db";
import { guestPlaceholderEmail, newDeviceSecret } from "@/lib/guests";
import { writeAuditEvent } from "@/lib/services/audit";
import { generateUniqueHandle, isUniqueClash, unusablePasswordHash } from "@/lib/services/new-accounts";

export type MemberJoin = "joined" | "already_member" | "no_player";

/**
 * Makes the Account's Player a Member of the Club, once. Someone who left
 * comes back. An Account with no Player yet has nothing to make a Member:
 * it finds its name from Home first.
 */
export async function joinAsMember(userId: string, clubId: string): Promise<MemberJoin> {
  const player = await prisma.player.findFirst({ where: { userId, deletedAt: null }, select: { id: true } });
  if (!player) return "no_player";

  const key = { clubId_playerId: { clubId, playerId: player.id } };
  const existing = await prisma.clubMember.findUnique({ where: key });
  if (existing && !existing.leftAt) return "already_member";

  // Upsert, so two taps at once make one membership.
  await prisma.clubMember.upsert({ where: key, create: { clubId, playerId: player.id }, update: { leftAt: null } });
  return "joined";
}

/**
 * Makes a Guest (#60, ADR 0003): an Account with only a name, its Player and
 * its membership in this Club, all at once. Returns the device secret, which
 * the caller puts in the device's cookie and never anywhere else; only its
 * hash is stored.
 */
export async function createGuest(name: string, clubId: string, now: Date): Promise<{ secret: string }> {
  const { secret, hash } = newDeviceSecret();

  for (let attempt = 0; ; attempt++) {
    try {
      const guest = await prisma.user.create({
        data: {
          email: guestPlaceholderEmail(),
          displayName: name,
          handle: await generateUniqueHandle(name),
          passwordHash: unusablePasswordHash(),
          guestSince: now,
          deviceSecretHash: hash,
          player: {
            create: {
              displayName: name,
              claimed: true,
              claimedAt: now,
              trustTier: "unverified",
              clubMemberships: { create: { clubId } },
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
          metadata: { createdByUserId: guest.id, type: "guest_joined", clubId },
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
