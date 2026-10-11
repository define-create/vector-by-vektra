import { type NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { startOfClubDay } from "@/lib/time/club-day";

// ---------------------------------------------------------------------------
// GET /api/tags
// Returns the distinct tags used in matches entered by the current player.
// Used for autocomplete in the match entry form and the filter sheet.
//
// Also returns `todayTag`: the tag of the last match the user entered today
// (club time) and played in, or null. The Match screen pre-fills it so an
// event name typed on the first match carries over to the rest of the day.
// Matches an admin entered for other people don't count.
// ---------------------------------------------------------------------------

export async function GET(_req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const matches = await prisma.match.findMany({
    where: {
      enteredByUserId: session.user.id,
      tag: { not: null },
      voidedAt: null,
    },
    select: { tag: true, matchDate: true },
    orderBy: { matchDate: "desc" },
  });

  // Deduplicate, preserving first-seen order (most recent first)
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const m of matches) {
    if (m.tag && !seen.has(m.tag)) {
      seen.add(m.tag);
      tags.push(m.tag);
    }
  }

  return NextResponse.json({ tags, todayTag: await findTodayTag(session.user.id) });
}

async function findTodayTag(userId: string): Promise<string | null> {
  const myPlayer = await prisma.player.findFirst({
    where: { userId, deletedAt: null },
    select: { id: true },
  });
  if (!myPlayer) return null;

  const lastMatchToday = await prisma.match.findFirst({
    where: {
      enteredByUserId: userId,
      voidedAt: null,
      createdAt: { gte: startOfClubDay(new Date()) },
      participants: { some: { playerId: myPlayer.id } },
    },
    select: { tag: true },
    orderBy: { createdAt: "desc" },
  });
  return lastMatchToday?.tag || null;
}
