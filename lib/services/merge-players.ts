// The Merge service (#57): the one way two Players become one. Admin Merge
// uses it now; adding an email to a Guest, merge review requests and Invites
// will too. All of the merged Player's history moves to the kept Player, and
// the merged Player is retired. Ratings catch up in the nightly recalculation,
// as they always have after a merge.

import { prisma } from "@/lib/db";
import { moveRosterEntries } from "@/lib/services/roster";
import { takeBackClashes } from "@/lib/services/honours";

export type MergeResult =
  | { ok: true; mergedName: string }
  | { ok: false; reason: "same_player" | "not_found" | "already_merged" | "shared_match"; message: string };

export async function mergePlayers(keepId: string, mergeId: string): Promise<MergeResult> {
  if (keepId === mergeId) {
    return { ok: false, reason: "same_player", message: "Choose two different Players." };
  }

  const [keep, merge] = await Promise.all([
    prisma.player.findUnique({ where: { id: keepId } }),
    prisma.player.findUnique({ where: { id: mergeId } }),
  ]);
  if (!keep || !merge) {
    return { ok: false, reason: "not_found", message: "Player not found." };
  }
  const alreadyMerged = (name: string): MergeResult => ({
    ok: false,
    reason: "already_merged",
    message: `${name} was already merged or removed.`,
  });
  if (merge.deletedAt) return alreadyMerged(merge.displayName);
  if (keep.deletedAt) return alreadyMerged(keep.displayName);

  return prisma.$transaction(async (tx): Promise<MergeResult> => {
    // Two Players in one Match (Void ones too) can't become one Player: they'd
    // be on both Teams, or twice on one.
    const shared = await tx.matchParticipant.findFirst({
      where: { playerId: keepId, match: { participants: { some: { playerId: mergeId } } } },
      select: { matchId: true },
    });
    if (shared) {
      return {
        ok: false,
        reason: "shared_match",
        message: `${keep.displayName} and ${merge.displayName} played in the same Match, so they can't be merged: one Player would be in that Match twice.`,
      };
    }

    // Retire the merged Player first, and only if nothing else has: of two
    // Merges at once, only one moves anything.
    const retired = await tx.player.updateMany({ where: { id: mergeId, deletedAt: null }, data: { deletedAt: new Date() } });
    if (retired.count === 0) return alreadyMerged(merge.displayName);

    await tx.matchParticipant.updateMany({ where: { playerId: mergeId }, data: { playerId: keepId } });
    await tx.ratingSnapshot.updateMany({ where: { playerId: mergeId }, data: { playerId: keepId } });
    // Their place in the results proposed by Disputes
    await tx.disputePlayer.updateMany({ where: { playerId: mergeId }, data: { playerId: keepId } });
    // Their Badges go with their Matches (#90), each once in a Club: where both
    // hold one, the kept Player's stays. The kept Player's choice of which show
    // beside their name stays too, so the moved ones come unchosen (#111).
    await takeBackClashes(tx, { playerId: mergeId }, { playerId: keepId }, null, new Date());
    await tx.givenBadge.updateMany({ where: { playerId: mergeId }, data: { playerId: keepId, chosenAt: null } });
    // Their place on Rosters
    await moveRosterEntries(tx, "playerId", mergeId, keepId);
    // Their Club memberships, where the kept Player isn't already a Member (#58)
    const keptClubs = await tx.clubMember.findMany({ where: { playerId: keepId }, select: { clubId: true } });
    await tx.clubMember.updateMany({
      where: { playerId: mergeId, clubId: { notIn: keptClubs.map((m) => m.clubId) } },
      data: { playerId: keepId },
    });

    return { ok: true, mergedName: merge.displayName };
  });
}
