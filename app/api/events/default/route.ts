import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { NO_CLUB } from "@/lib/clubs";
import { openClubOf } from "@/lib/services/open-club";
import { defaultEvent } from "@/lib/services/event-choice";

// GET /api/events/default: the Event this Recorder starts a new Club Day with,
// the automatic Event's name, free of other Clubs' Events, the open Club's time
// zone, and whether the Account is in no Club yet, so this Match starts its
// Club (#83).

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  // The open Club's Events and day (#81).
  const club = await openClubOf(prisma, session.user.id);
  const chosen = await defaultEvent(prisma, session.user.id, new Date(), club);
  return NextResponse.json({
    event: chosen?.event ?? null,
    automatic: chosen?.automatic ?? null,
    timeZone: club.timeZone,
    firstMatch: club.id === NO_CLUB,
  });
}
