import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { recentEvents } from "@/lib/services/event-choice";

// GET /api/events/recent: Events anyone recorded a Match under in the last 7 days.

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ events: await recentEvents(prisma, session.user.id, new Date()) });
}
