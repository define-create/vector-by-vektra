import { type NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { openClubOf } from "@/lib/services/open-club";
import { normaliseName } from "@/lib/name-key";
import { findEventName } from "@/lib/services/event-record";
import { listTodaysMatches } from "@/lib/services/todays-matches";

// ---------------------------------------------------------------------------
// Today's Matches (#146): GET ?event= answers { matches }, the Matches this
// Account recorded this Club Day under the Event, newest first. No `event`
// means those recorded with No Event.
// ---------------------------------------------------------------------------

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const userId = session.user.id;

  const typed = normaliseName(req.nextUrl.searchParams.get("event") ?? "");
  // The open Club's Matches and day (#81).
  const club = await openClubOf(prisma, userId);
  const name = typed ? await findEventName(prisma, typed, club.id) : null;
  return NextResponse.json({ matches: await listTodaysMatches(prisma, name, new Date(), club, userId) });
}
