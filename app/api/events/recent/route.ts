import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { openClubOf } from "@/lib/services/open-club";
import { recentEvents } from "@/lib/services/event-choice";

// GET /api/events/recent: Events anyone recorded a Match under in the last 7 days.

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  // The open Club's Events (#81).
  const club = await openClubOf(prisma, session.user.id);
  return NextResponse.json({ events: await recentEvents(prisma, session.user.id, new Date(), club) });
}
