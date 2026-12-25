import { type NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { GUEST_COOKIE, guestCookieOptions } from "@/lib/guests";
import { MAX_NAME_LENGTH, tidyName } from "@/lib/names";
import { checkGuestSecret } from "@/lib/services/sign-in";
import { createGuest } from "@/lib/services/joining";

// ---------------------------------------------------------------------------
// POST /api/start { name } — the open way in (#83): someone who found Vector
// on their own types a name and becomes a Guest in no Club yet. Their first
// Match starts their Club. The device gets the Guest's secret in a cookie;
// the page then signs in as the Guest { status: "guest" }.
// Public, and limited per IP in the proxy.
//
//   signed in, or this device's Guest still works: 409, and nothing is made
// ---------------------------------------------------------------------------

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (session?.user?.id) {
    return NextResponse.json({ error: "You're already signed in." }, { status: 409 });
  }

  const deviceSecret = req.cookies.get(GUEST_COOKIE)?.value;
  if (deviceSecret && (await checkGuestSecret(deviceSecret))) {
    return NextResponse.json({ error: "You're already in as a Guest on this phone. Reload to sign back in." }, { status: 409 });
  }

  const body = (await req.json().catch(() => null)) as { name?: unknown } | null;
  const name = tidyName(body?.name);
  if (!name) {
    return NextResponse.json({ error: `Enter your name, up to ${MAX_NAME_LENGTH} characters.` }, { status: 400 });
  }

  const { secret } = await createGuest(name, null, new Date());

  const res = NextResponse.json({ status: "guest" });
  res.cookies.set(GUEST_COOKIE, secret, guestCookieOptions);
  return res;
}
