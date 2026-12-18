import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { defaultEvent } from "@/lib/services/event-choice";

// GET /api/events/default: the Event this Recorder starts a new Club Day with.

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ event: await defaultEvent(prisma, session.user.id, new Date()) });
}
