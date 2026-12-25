import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { openClubOf } from "@/lib/services/open-club";
import { defaultEvent } from "@/lib/services/event-choice";

// GET /api/events/default: the Event this Recorder starts a new Club Day with,
// and the open Club's time zone, for naming the automatic Event.

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  // The open Club's Events and day (#81).
  const club = await openClubOf(prisma, session.user.id);
  return NextResponse.json({
    event: await defaultEvent(prisma, session.user.id, new Date(), club),
    timeZone: club.timeZone,
  });
}
