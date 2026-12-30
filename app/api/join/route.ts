import { type NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { GUEST_COOKIE, guestCookieOptions } from "@/lib/guests";
import { NICKNAME_RULE, tidyName } from "@/lib/names";
import { checkGuestSecret } from "@/lib/services/sign-in";
import { DEAD_LINK_MESSAGE, clubForJoinToken } from "@/lib/services/join-link";
import { askToAddMatches, createGuest, findNameMatches, joinAsMember, playedHereBefore } from "@/lib/services/joining";

// ---------------------------------------------------------------------------
// POST /api/join { token, name?, differentPerson?, mergePlayerId?, newHere? }
// — joins a Club with its link (#59, #60, #61, #134).
// Public, and limited per IP in the proxy.
//
//   signed in    a Player not yet a Member of a Club with Unclaimed Players is
//                asked first, and nothing is made (#134)
//                { status: "played_here", clubName, players }
//                With mergePlayerId (one of them) or newHere: true, or when
//                not asked, the Account's Player becomes a Member, once
//                { status: "joined" | "already_member" | "no_player", clubName }
//                With mergePlayerId, the Club's Admins are asked to merge that
//                Player into theirs, unless it was claimed meanwhile
//                { ..., asked: { playerId, name } }
//   signed out   with a name, the Club's Members are checked for it first
//                (#61): if any has it, nothing is made and the page asks
//                "Is this you?" { status: "name_match", clubName, name, found }.
//                Otherwise, or with differentPerson: true ("I'm a different
//                <name>"), a Guest is made and the device gets its secret in
//                a cookie; the page then signs in as the Guest
//                { status: "guest", clubName }
//   signed out, but this device's Guest still works: 409, and nothing is made
//   a replaced, unknown or closed Club's link: 410, and nothing is made
// ---------------------------------------------------------------------------

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as {
    token?: unknown;
    name?: unknown;
    differentPerson?: unknown;
    mergePlayerId?: unknown;
    newHere?: unknown;
  } | null;
  const token = typeof body?.token === "string" ? body.token : "";

  const club = await clubForJoinToken(prisma, token);
  if (!club) return NextResponse.json({ error: DEAD_LINK_MESSAGE }, { status: 410 });

  const session = await getServerSession(authOptions);
  if (session?.user?.id) {
    const userId = session.user.id;
    const picked = typeof body?.mergePlayerId === "string" ? body.mergePlayerId : null;
    if (!picked && body?.newHere !== true) {
      const players = await playedHereBefore(userId, club.id);
      if (players) return NextResponse.json({ status: "played_here", clubName: club.name, players });
    }
    const status = await joinAsMember(userId, club.id);
    if (status === "joined") revalidateTag("command", "default");
    const name = picked && status === "joined" ? await askToAddMatches(userId, club.id, picked) : null;
    return NextResponse.json({ status, clubName: club.name, ...(name ? { asked: { playerId: picked, name } } : {}) });
  }

  // This device's Guest still works: it signs back in, not a second Guest (#60).
  const deviceSecret = req.cookies.get(GUEST_COOKIE)?.value;
  if (deviceSecret && (await checkGuestSecret(deviceSecret))) {
    return NextResponse.json({ error: "You're already in as a Guest on this phone. Reload to sign back in." }, { status: 409 });
  }

  const name = tidyName(body?.name);
  if (!name) {
    return NextResponse.json({ error: NICKNAME_RULE }, { status: 400 });
  }

  if (body?.differentPerson !== true) {
    const found = await findNameMatches(name, club.id);
    if (found) return NextResponse.json({ status: "name_match", clubName: club.name, name, found });
  }

  const { secret } = await createGuest(name, club.id, new Date());
  revalidateTag("command", "default");

  const res = NextResponse.json({ status: "guest", clubName: club.name });
  res.cookies.set(GUEST_COOKIE, secret, guestCookieOptions);
  return res;
}
