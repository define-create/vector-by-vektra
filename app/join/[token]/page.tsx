import { getServerSession } from "next-auth";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { GUEST_COOKIE } from "@/lib/guests";
import { prisma } from "@/lib/db";
import { DEAD_LINK_TITLE, DEAD_LINK_WORDS, clubForJoinToken } from "@/lib/services/join-link";
import { playedHereBefore } from "@/lib/services/joining";
import { EmptyScreen } from "@/components/EmptyScreen";
import { OtherWayIn, SignedOutPage } from "@/components/SignedOutPage";
import { AlertTriangleIcon } from "@/components/VectorIcons";
import JoinClub from "./JoinClub";

// A Club's join link (#59, #60), in the signed-out layout (#128). Public.
// Opening it only reads: joining happens when the visitor presses Join, or
// answers "Played here before?" (#134).

export default async function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [club, session] = await Promise.all([clubForJoinToken(prisma, token), getServerSession(authOptions)]);

  // A Guest whose session ended signs back in first, so scanning the code
  // again doesn't make a second Guest in its place (#60).
  if (!session?.user?.id && (await cookies()).has(GUEST_COOKIE)) {
    redirect(`/sign-in/guest?next=${encodeURIComponent(`/join/${token}`)}`);
  }

  if (club) {
    const userId = session?.user?.id;
    // Signed in, it may first ask whether they played here under another name (#134).
    const unclaimed = userId ? await playedHereBefore(userId, club.id) : null;
    return <JoinClub token={token} clubName={club.name} signedIn={Boolean(userId)} unclaimed={unclaimed} />;
  }

  // A replaced or unknown link: the whole page is one empty screen.
  return (
    <SignedOutPage
      otherWaysIn={
        <OtherWayIn question="Already have an Account?" href="/sign-in">
          Sign in
        </OtherWayIn>
      }
    >
      <EmptyScreen icon={AlertTriangleIcon} title={DEAD_LINK_TITLE}>
        {DEAD_LINK_WORDS}
      </EmptyScreen>
    </SignedOutPage>
  );
}
