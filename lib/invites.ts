// What an Invite that can't be used says (#67), the same on the Invite page
// and from its claim route, and when its Player is no longer free to claim.

/** How someone who has played here gets their history: a Claim needs an Invite or an Admin (#70). */
export const ASK_FOR_INVITE = "Ask someone you played with, or an Admin, for your Invite.";

export const INVITE_REFUSALS = {
  unknown: "This Invite link doesn't work. Ask whoever sent it for a new one.",
  used: (inviterName: string) => `This Invite has already been used. Ask ${inviterName} for a new one.`,
  expired: (inviterName: string) => `This Invite has expired. Ask ${inviterName} for a new one.`,
  claimed: "This Player has already been claimed.",
};

/** A Player claimed some other way, or merged away, has no use for an Invite. */
export function isTaken(player: { userId: string | null; claimed: boolean; deletedAt: Date | null }): boolean {
  return player.userId !== null || player.claimed || Boolean(player.deletedAt);
}
