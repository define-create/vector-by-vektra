import { type NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { normaliseName } from "@/lib/name-key";
import { openClubIdOf } from "@/lib/services/open-club";
import { noClubReply } from "@/lib/services/no-club-reply";
import { NO_CLUB } from "@/lib/clubs";
import { databaseSourceFor } from "@/lib/screen-data/database";
import { deleteUnusedEvent, ensureEvent, TagTaken, tagTakenReply } from "@/lib/services/event-record";
import { getEventData } from "@/lib/services/events";
import { closedClubReply, isClubClosed } from "@/lib/services/closed-club-reply";

// Public (auth-required) event data endpoint — no admin role check.

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const tag = req.nextUrl.searchParams.get("tag");

  if (!tag || tag.trim() === "") {
    return NextResponse.json({ error: "tag is required" }, { status: 400 });
  }

  const clubId = await openClubIdOf(prisma, session.user.id);
  const data = await getEventData(clubId, tag.trim());
  const disputed = await databaseSourceFor(clubId).disputedMatchIds(session.user.id);
  return NextResponse.json({
    ...data,
    matches: data.matches.map((m) => ({ ...m, disputed: disputed.has(m.id) })),
  });
}

// POST /api/events { name }: creates an Event ahead of its first Match. Any
// Account can. If the name is taken, ignoring case and spaces, it answers with
// the existing Event's name.

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as { name?: unknown } | null;
  const name = typeof body?.name === "string" ? normaliseName(body.name) : "";
  if (!name) {
    return NextResponse.json({ error: "name is required" }, { status: 400 });
  }

  // In the open Club; a name another Club uses is refused (#81). An Account
  // in no Club starts one with its first Match first (#83).
  const clubId = await openClubIdOf(prisma, session.user.id);
  if (clubId === NO_CLUB) return noClubReply();
  if (await isClubClosed(prisma, clubId)) return closedClubReply();
  try {
    return NextResponse.json({ event: await ensureEvent(prisma, name, session.user.id, clubId) });
  } catch (err) {
    if (err instanceof TagTaken) return tagTakenReply(err);
    throw err;
  }
}

// DELETE /api/events?name=: deletes an Event you created that has no Matches.

const REFUSED = {
  not_found: { status: 404, error: "This Event doesn't exist any more." },
  not_yours: { status: 403, error: "Only the person who created an Event can delete it." },
  has_matches: { status: 409, error: "This Event has Matches now, so it can't be deleted." },
} as const;

export async function DELETE(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const userId = session.user.id;

  const name = req.nextUrl.searchParams.get("name") ?? "";
  const clubId = await openClubIdOf(prisma, userId);
  if (await isClubClosed(prisma, clubId)) return closedClubReply();
  const result = await prisma.$transaction((tx) => deleteUnusedEvent(tx, name, userId, clubId));
  if (result !== "deleted") {
    const { status, error } = REFUSED[result];
    return NextResponse.json({ error }, { status });
  }
  return NextResponse.json({ ok: true });
}
