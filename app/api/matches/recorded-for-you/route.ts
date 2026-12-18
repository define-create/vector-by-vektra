import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getRecordedForYou, markRecordedForYouSeen } from "@/lib/services/recorded-for-you";

// ---------------------------------------------------------------------------
// POST /api/matches/recorded-for-you — open "Recorded for you" (#46).
//
// Answers { matches, unseen }: the list as it is now, which may have grown
// since the home screen loaded, and how many in it were new. It then counts
// them all as seen, so only later recordings bring the badge back.
// ---------------------------------------------------------------------------

export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Taken before the list is read: a Match recorded in between stays unseen.
  const openedAt = new Date();
  try {
    const list = await getRecordedForYou(session.user.id, openedAt);
    await markRecordedForYouSeen(session.user.id, openedAt);
    return NextResponse.json(list);
  } catch (error) {
    console.error("[POST /api/matches/recorded-for-you] Error:", error);
    return NextResponse.json({ error: "Failed to open the list" }, { status: 500 });
  }
}
