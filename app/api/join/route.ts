import { type NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { GUEST_COOKIE, guestCookieOptions } from "@/lib/guests";
import { tidyName } from "@/lib/names";
import { DEAD_LINK_MESSAGE, clubForJoinToken } from "@/lib/services/join-link";
import { createGuest, joinAsMember } from "@/lib/services/joining";

// ---------------------------------------------------------------------------
// POST /api/join { token, name? } — joins a Club with its link (#59, #60).
// Public, and limited per IP in the proxy.
//
//   signed in    the Account's Player becomes a Member, once
//                { status: "joined" | "already_member" | "no_player", clubName }
//   signed out   with a name, a Guest is made and the device gets its secret
//                in a cookie; the page then signs in as the Guest
//                { status: "guest", clubName }
//   a replaced, unknown or closed Club's link: 410, and nothing is made
// ---------------------------------------------------------------------------

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { token?: unknown; name?: unknown } | null;
  const token = typeof body?.token === "string" ? body.token : "";

  const club = await clubForJoinToken(prisma, token);
  if (!club) return NextResponse.json({ error: DEAD_LINK_MESSAGE }, { status: 410 });

  const session = await getServerSession(authOptions);
  if (session?.user?.id) {
    const status = await joinAsMember(session.user.id, club.id);
    if (status === "joined") revalidateTag("command", "default");
    return NextResponse.json({ status, clubName: club.name });
  }

  const name = tidyName(body?.name);
  if (!name) return NextResponse.json({ error: "Enter your name, up to 50 characters." }, { status: 400 });

  const { secret } = await createGuest(name, club.id, new Date());
  revalidateTag("command", "default");

  const res = NextResponse.json({ status: "guest", clubName: club.name });
  res.cookies.set(GUEST_COOKIE, secret, guestCookieOptions);
  return res;
}
