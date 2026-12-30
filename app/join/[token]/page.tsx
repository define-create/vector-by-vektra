import { getServerSession } from "next-auth";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { GUEST_COOKIE } from "@/lib/guests";
import { prisma } from "@/lib/db";
import { DEAD_LINK_MESSAGE, clubForJoinToken } from "@/lib/services/join-link";
import { Notice } from "@/components/Notice";
import JoinClub from "./JoinClub";

// A Club's join link (#59, #60). Public. Opening it only reads: joining
// happens when the visitor presses Join.

export default async function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [club, session] = await Promise.all([clubForJoinToken(prisma, token), getServerSession(authOptions)]);

  // A Guest whose session ended signs back in first, so scanning the code
  // again doesn't make a second Guest in its place (#60).
  if (!session?.user?.id && (await cookies()).has(GUEST_COOKIE)) {
    redirect(`/sign-in/guest?next=${encodeURIComponent(`/join/${token}`)}`);
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        {club ? (
          <JoinClub token={token} clubName={club.name} signedIn={Boolean(session?.user?.id)} />
        ) : (
          <>
            <h1 className="text-2xl font-semibold mb-3">Join a Club</h1>
            <Notice kind="error" title="This join link doesn't work" stays>
              {DEAD_LINK_MESSAGE}
            </Notice>
          </>
        )}
      </div>
    </div>
  );
}
