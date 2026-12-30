// What an Invite that can't be used says (#67), the same on the Invite page
// and from its claim route, and when its Player is no longer free to claim.

/** How someone who has played here gets their history: a Claim needs an Invite or an Admin (#70). */
export const ASK_FOR_INVITE = "Ask someone you played with, or an Admin, for your Invite.";

/** An Invite that can't be used, as the Invite page's empty screen says it: a title and a line (#130). */
export interface DeadInvite {
  title: string;
  line: string;
}

export const DEAD_INVITES = {
  unknown: { title: "This Invite doesn't work", line: "Ask whoever sent it for a new one." },
  used: (inviterName: string): DeadInvite => ({ title: "This Invite has already been used", line: `Ask ${inviterName} for a new one.` }),
  expired: (inviterName: string): DeadInvite => ({ title: "This Invite has expired", line: `Ask ${inviterName} for a new one.` }),
} as const;

/** The same, in one sentence, as the claim route answers. */
const inOne = ({ title, line }: DeadInvite) => `${title}. ${line}`;

export const INVITE_REFUSALS = {
  unknown: inOne(DEAD_INVITES.unknown),
  used: (inviterName: string) => inOne(DEAD_INVITES.used(inviterName)),
  expired: (inviterName: string) => inOne(DEAD_INVITES.expired(inviterName)),
  claimed: "This Player has already been claimed.",
};

/** A Player claimed some other way, or merged away, has no use for an Invite. */
export function isTaken(player: { userId: string | null; claimed: boolean; deletedAt: Date | null }): boolean {
  return player.userId !== null || player.claimed || Boolean(player.deletedAt);
}
