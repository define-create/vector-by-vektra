import crypto from "crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { GUEST_COOKIE } from "@/lib/guests";
import { DEAD_INVITES, isTaken, type DeadInvite } from "@/lib/invites";
import { inviteClubOf } from "@/lib/services/joining";
import { ButtonLink } from "@/components/Button";
import { EmptyScreen } from "@/components/EmptyScreen";
import { OtherWayIn, SignedOutPage } from "@/components/SignedOutPage";
import { AlertTriangleIcon } from "@/components/VectorIcons";
import InviteClaimButton from "./InviteClaimButton";
import { PlayerCard, RecentMatches, matchesLabel, type RecentMatch } from "./PlayerProof";

// An Invite (#67), in the signed-out layout (#130): who sent it, the question,
// then the Player first, with their recent Matches. Public. Signed in with a
// Player of their own, its Matches join theirs (#68).

export default async function InvitePage(
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

  // Query DB directly (same data as API)
  const invite = await prisma.inviteToken.findUnique({
    where: { tokenHash },
    include: {
      player: true,
      invitedBy: true,
    },
  });

  // One whose Club is gone, or whose Player was removed from it, doesn't work.
  if (!invite || !(await inviteClubOf(prisma, invite))) return <UnusableInvite dead={DEAD_INVITES.unknown} />;

  const now = new Date();
  let status: "active" | "expired" | "claimed";
  // A Player claimed some other way, or merged away, has no use for an older Invite.
  if (invite.claimedAt || isTaken(invite.player)) {
    status = "claimed";
  } else if (invite.expiresAt < now) {
    status = "expired";
  } else {
    status = "active";
  }

  const inviterName = invite.invitedBy.displayName;
  const player = invite.player;

  // Check current session for authenticated one-click claim
  const session = await getServerSession(authOptions);
  const currentUserId = session?.user?.id ?? null;

  let currentUserPlayer: { id: string; displayName: string } | null = null;
  if (currentUserId) {
    const userWithPlayer = await prisma.user.findUnique({
      where: { id: currentUserId },
      include: { player: true },
    });
    if (userWithPlayer?.player && !userWithPlayer.player.deletedAt) {
      currentUserPlayer = {
        id: userWithPlayer.player.id,
        displayName: userWithPlayer.player.displayName,
      };
    }
  }

  // ── Terminal states ──────────────────────────────────────────────────────

  if (status === "claimed") {
    return <UnusableInvite dead={DEAD_INVITES.used(inviterName)} />;
  }
  if (status === "expired") {
    return <UnusableInvite dead={DEAD_INVITES.expired(inviterName)} />;
  }

  // A Guest whose session ended signs back in first, so opening the Invite
  // makes no second Guest in its place (#60, #67).
  if (!currentUserId && (await cookies()).has(GUEST_COOKIE)) {
    redirect(`/sign-in/guest?next=${encodeURIComponent(`/invite/${token}`)}`);
  }

  // ── Active invite ─────────────────────────────────────────────────────────

  // Count shared matches
  const inviterUser = await prisma.user.findUnique({
    where: { id: invite.invitedByUserId },
    include: { player: true },
  });
  const inviterMatchCount = inviterUser?.player
    ? await prisma.matchParticipant.count({
        where: {
          playerId: inviterUser.player.id,
          match: {
            voidedAt: null,
            participants: { some: { playerId: player.id } },
          },
        },
      })
    : 0;

  // Recent matches
  const participations = await prisma.matchParticipant.findMany({
    where: {
      playerId: player.id,
      match: { voidedAt: null },
    },
    include: {
      match: {
        include: {
          participants: {
            include: { player: { select: { displayName: true } } },
          },
          games: { orderBy: { gameOrder: "asc" } },
        },
      },
    },
    orderBy: { match: { matchDate: "desc" } },
    take: 3,
  });

  const recentMatches: RecentMatch[] = participations.map((p) => {
    const myTeam = p.team;
    const games = p.match.games;
    let t1 = 0; let t2 = 0;
    for (const g of games) {
      if (g.team1Score > g.team2Score) t1++;
      else if (g.team2Score > g.team1Score) t2++;
    }
    const won = myTeam === 1 ? t1 > t2 : t2 > t1;
    const scoreStr = games
      .map((g) => myTeam === 1 ? `${g.team1Score}–${g.team2Score}` : `${g.team2Score}–${g.team1Score}`)
      .join(", ");
    const partner = p.match.participants.find(
      (mp) => mp.team === myTeam && mp.playerId !== player.id,
    );
    const opponents = p.match.participants
      .filter((mp) => mp.team !== myTeam)
      .map((mp) => mp.player.displayName);
    return {
      date: p.match.matchDate,
      won,
      score: scoreStr,
      partnerName: partner?.player.displayName ?? null,
      opponentNames: opponents,
    };
  });

  // Total match count
  const matchCount = await prisma.matchParticipant.count({
    where: { playerId: player.id, match: { voidedAt: null } },
  });

  // Last 7 results
  const last7 = await prisma.matchParticipant.findMany({
    where: { playerId: player.id, match: { voidedAt: null } },
    include: { match: { include: { games: true } } },
    orderBy: { match: { matchDate: "desc" } },
    take: 7,
  });
  const lastResults = last7.map((p) => {
    const games = p.match.games;
    let t1 = 0; let t2 = 0;
    for (const g of games) {
      if (g.team1Score > g.team2Score) t1++;
      else if (g.team2Score > g.team1Score) t2++;
    }
    return p.team === 1 ? t1 > t2 : t2 > t1;
  }).reverse();

  const winPct = player.winPct != null ? Math.round(player.winPct * 100) : null;
  const together = `${inviterName} invited you${inviterMatchCount > 0 ? ` · ${matchesLabel(inviterMatchCount)} together` : ""}`;
  const theirs = (
    <>
      <PlayerCard name={player.displayName} rating={player.rating} matchCount={matchCount} winPct={winPct} last={lastResults} />
      {recentMatches.length > 0 && <RecentMatches matches={recentMatches} />}
    </>
  );

  // ── Signed in as whoever made the Invite: it's for someone else ─────────
  if (currentUserId && currentUserId === invite.invitedByUserId) {
    return (
      <SignedOutPage above={`You invited ${player.displayName}`} title={`Send this to ${player.displayName}`}>
        {theirs}
      </SignedOutPage>
    );
  }

  // ── Signed in with a Player of their own: merge this one into it (#68) ──
  if (currentUserId && currentUserPlayer) {
    return (
      <SignedOutPage above={together} title={`Is ${player.displayName} also you?`}>
        {theirs}
        <p className="text-body text-sub">
          Their Matches join <span className="font-semibold text-ink">{currentUserPlayer.displayName}</span>&apos;s.
        </p>
        <InviteClaimButton token={token} label="Yes, add my Matches" />
        <NotMe />
      </SignedOutPage>
    );
  }

  // ── Signed in with no Player yet: claim this one ─────────────────────────
  if (currentUserId) {
    return (
      <SignedOutPage above={together} title="Is this you?">
        {theirs}
        <InviteClaimButton token={token} label="Yes, this is me" />
        <NotMe />
      </SignedOutPage>
    );
  }

  // ── Signed out: a newcomer is in at once, as a Guest who owns this Player (#67) ──
  return (
    <SignedOutPage
      above={together}
      title="Is this you?"
      otherWaysIn={
        <OtherWayIn question="Already have an Account?" href={`/sign-in?inviteToken=${token}`}>
          Sign in
        </OtherWayIn>
      }
    >
      {theirs}
      <InviteClaimButton token={token} label="Yes, this is me" />
      <p className="-mt-1 text-center text-caption text-meta">No email needed. You can add one later.</p>
    </SignedOutPage>
  );
}

// ---------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------

/** An Invite that can't be used, unknown, used or expired: the whole page is one empty screen. */
function UnusableInvite({ dead }: { dead: DeadInvite }) {
  return (
    <SignedOutPage
      otherWaysIn={
        <OtherWayIn question="Already have an Account?" href="/sign-in">
          Sign in
        </OtherWayIn>
      }
    >
      <EmptyScreen icon={AlertTriangleIcon} title={dead.title}>
        {dead.line}
      </EmptyScreen>
    </SignedOutPage>
  );
}

/** "Not me" leaves the Invite as it is and goes Home. */
function NotMe() {
  return (
    <ButtonLink kind="secondary" full href="/command">
      Not me
    </ButtonLink>
  );
}
