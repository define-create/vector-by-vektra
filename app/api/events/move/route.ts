import { type NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { nameKey, normaliseName } from "@/lib/name-key";
import { moveTodaysMatches } from "@/lib/services/event-record";

// POST /api/events/move { from, to }: moves the Matches this Account recorded
// this Club Day from one Event to another, or to No Event when `to` is null
// (#39). It answers with the Event they are now under and how many moved.

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const userId = session.user.id;

  const body = ((await req.json().catch(() => null)) ?? {}) as { from?: unknown; to?: unknown };
  const from = typeof body.from === "string" ? normaliseName(body.from) : "";
  const to = typeof body.to === "string" ? normaliseName(body.to) : body.to;
  if (!from || (to !== null && (typeof to !== "string" || !to))) {
    return NextResponse.json({ error: "Both 'from' and 'to' are required" }, { status: 400 });
  }
  if (to !== null && nameKey(from) === nameKey(to)) {
    return NextResponse.json({ error: "These Matches are already under this Event" }, { status: 400 });
  }

  const result = await prisma.$transaction((tx) => moveTodaysMatches(tx, from, to, userId, new Date()));

  // Every Leaderboard is cached under "event", so this covers both Events.
  revalidateTag("event", "default");
  revalidateTag("command-data", "default");

  return NextResponse.json(result);
}
