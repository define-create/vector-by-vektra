import { type NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { GUEST_COOKIE, guestCookieOptions } from "@/lib/guests";
import { MAX_NAME_LENGTH, tidyName } from "@/lib/names";
import { checkGuestSecret } from "@/lib/services/sign-in";
import { DEAD_LINK_MESSAGE, clubForJoinToken } from "@/lib/services/join-link";
import { createGuest, findNameMatches, joinAsMember } from "@/lib/services/joining";

// ---------------------------------------------------------------------------
// POST /api/join { token, name?, differentPerson? } — joins a Club with its
// link (#59, #60, #61).
// Public, and limited per IP in the proxy.
//
//   signed in    the Account's Player becomes a Member, once
//                { status: "joined" | "already_member" | "no_player", clubName }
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
  const body = (await req.json().catch(() => null)) as { token?: unknown; name?: unknown; differentPerson?: unknown } | null;
  const token = typeof body?.token === "string" ? body.token : "";

  const club = await clubForJoinToken(prisma, token);
  if (!club) return NextResponse.json({ error: DEAD_LINK_MESSAGE }, { status: 410 });

  const session = await getServerSession(authOptions);
  if (session?.user?.id) {
    const status = await joinAsMember(session.user.id, club.id);
    if (status === "joined") revalidateTag("command", "default");
    return NextResponse.json({ status, clubName: club.name });
  }

  // This device's Guest still works: it signs back in, not a second Guest (#60).
  const deviceSecret = req.cookies.get(GUEST_COOKIE)?.value;
  if (deviceSecret && (await checkGuestSecret(deviceSecret))) {
    return NextResponse.json({ error: "You're already in as a Guest on this phone. Reload to sign back in." }, { status: 409 });
  }

  const name = tidyName(body?.name);
  if (!name) {
    return NextResponse.json({ error: `Enter your name, up to ${MAX_NAME_LENGTH} characters.` }, { status: 400 });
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
