import { type NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { searchEvents } from "@/lib/services/event-choice";

// GET /api/events/search?q=: Events of any age whose name contains q.

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const q = req.nextUrl.searchParams.get("q") ?? "";
  return NextResponse.json({ events: await searchEvents(prisma, q, session.user.id, new Date()) });
}
