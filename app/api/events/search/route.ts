import { type NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { openClubOf } from "@/lib/services/open-club";
import { searchEvents } from "@/lib/services/event-choice";

// GET /api/events/search?q=: Events of any age whose name contains q.

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const q = req.nextUrl.searchParams.get("q") ?? "";
  // The open Club's Events (#81).
  const club = await openClubOf(prisma, session.user.id);
  return NextResponse.json({ events: await searchEvents(prisma, q, session.user.id, new Date(), club) });
}
