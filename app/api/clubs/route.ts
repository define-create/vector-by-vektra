// POST /api/clubs { name, timeZone } — starts another Club from the switcher
// (#83, ADR 0005). The Account must already be in a Club: an Account in none
// starts its first by recording a Match. It becomes the new Club's Admin, its
// Player a Member, and the Club opens. Within the Club limit, and not for a
// Guest, who starts a Club only with a first Match.

import { type NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { NO_CLUB } from "@/lib/clubs";
import { isGuest } from "@/lib/guests";
import { CLUB_NAME_RULE, MAX_CLUB_NAME_LENGTH, tidyName } from "@/lib/names";
import { openClubIdOf } from "@/lib/services/open-club";
import { noClubReply } from "@/lib/services/no-club-reply";
import { ClubLimitReached, clubLimitMessage, clubTimeZone, clubsLeftToStart, startClub } from "@/lib/services/start-club";

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { name?: unknown; timeZone?: unknown } | null;
  const name = tidyName(body?.name, MAX_CLUB_NAME_LENGTH);
  if (!name) {
    return NextResponse.json({ error: CLUB_NAME_RULE }, { status: 400 });
  }

  if ((await openClubIdOf(prisma, userId)) === NO_CLUB) {
    return noClubReply();
  }

  const account = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, displayName: true, guestSince: true, clubLimit: true, player: { select: { id: true, deletedAt: true } } },
  });
  if (!account) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  // A Guest starts a Club only by recording a first Match (#53, part 2).
  if (isGuest(account)) {
    return NextResponse.json({ error: "guest", message: "Add your email to start another Club." }, { status: 403 });
  }
  const noClubLeft = () => NextResponse.json({ error: "club_limit", message: clubLimitMessage(account) }, { status: 403 });
  if ((await clubsLeftToStart(prisma, account)) < 1) return noClubLeft();

  const player = account.player && !account.player.deletedAt ? account.player.id : null;
  let club;
  try {
    club = await prisma.$transaction((tx) =>
      startClub(tx, account, { name, timeZone: clubTimeZone(body?.timeZone) }, player),
    );
  } catch (err) {
    // Another Club was started at the same moment and used the last place.
    if (err instanceof ClubLimitReached) return noClubLeft();
    throw err;
  }
  return NextResponse.json({ club: { id: club.id, name: club.name } }, { status: 201 });
}
