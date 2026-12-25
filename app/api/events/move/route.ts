import { type NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { openClubOf } from "@/lib/services/open-club";
import { noClubReply } from "@/lib/services/no-club-reply";
import { NO_CLUB } from "@/lib/clubs";
import { nameKey, normaliseName } from "@/lib/name-key";
import { countMatchesToday } from "@/lib/services/event-choice";
import { findEventName, moveTodaysMatches, TagTaken, tagTakenReply } from "@/lib/services/event-record";
import { closedClubReply } from "@/lib/services/closed-club-reply";

// ---------------------------------------------------------------------------
// Moving the Matches this Account recorded this Club Day to another Event (#39).
//
//   GET  ?from=        how many there are to move: { count }. No `from` means
//                      those recorded with No Event.
//   POST { from, to }  moves them. Null means No Event, on either side. Answers
//                      with the Event they are now under and how many moved.
// ---------------------------------------------------------------------------

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const from = normaliseName(req.nextUrl.searchParams.get("from") ?? "");
  // The open Club's Matches and day (#81).
  const club = await openClubOf(prisma, session.user.id);
  const name = from ? await findEventName(prisma, from, club.id) : null;
  return NextResponse.json({ count: await countMatchesToday(prisma, name, new Date(), club, session.user.id) });
}

/** A named Event, null for No Event, or undefined if it's neither. */
function readEvent(value: unknown): string | null | undefined {
  if (value === null) return null;
  return (typeof value === "string" && normaliseName(value)) || undefined;
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const userId = session.user.id;

  const body = ((await req.json().catch(() => null)) ?? {}) as { from?: unknown; to?: unknown };
  const from = readEvent(body.from);
  const to = readEvent(body.to);
  if (from === undefined || to === undefined) {
    return NextResponse.json({ error: "Both 'from' and 'to' are required" }, { status: 400 });
  }
  if (nameKey(from ?? "") === nameKey(to ?? "")) {
    return NextResponse.json({ error: "These Matches are already under this Event" }, { status: 400 });
  }

  const club = await openClubOf(prisma, userId);
  if (club.id === NO_CLUB) return noClubReply();
  if (club.closed) return closedClubReply();
  let result: Awaited<ReturnType<typeof moveTodaysMatches>>;
  try {
    result = await prisma.$transaction((tx) => moveTodaysMatches(tx, from, to, userId, new Date(), club));
  } catch (err) {
    if (err instanceof TagTaken) return tagTakenReply(err);
    throw err;
  }

  // Every Leaderboard is cached under "event", so this covers both Events.
  revalidateTag("event", "default");
  revalidateTag("command-data", "default");

  return NextResponse.json(result);
}
