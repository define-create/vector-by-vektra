// A Guest asks for a code to add an email (#63). The code is one for adding
// an email, so it can't sign anyone in. As with signing in, the answer is the
// same whatever the email, and one address can't be flooded with codes. The
// proxy limits requests per IP.

import { type NextRequest, NextResponse, after } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { sendAddEmailCodeEmail } from "@/lib/email";
import { sha256Hex } from "@/lib/hash";
import { emailCodeAddressLimiter } from "@/lib/rate-limit";
import { isAddableEmail, liveGuest } from "@/lib/services/add-email";
import { issueEmailCode, normaliseEmail } from "@/lib/services/sign-in";

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!(await liveGuest(session.user.id))) {
    return NextResponse.json({ error: "Only a Guest adds an email this way." }, { status: 403 });
  }

  const body = (await req.json().catch(() => null)) as { email?: unknown } | null;
  const email = typeof body?.email === "string" ? normaliseEmail(body.email) : "";
  if (!isAddableEmail(email)) {
    return NextResponse.json({ error: "Enter a valid email." }, { status: 400 });
  }

  const answer = NextResponse.json({ message: "Check your email." });

  try {
    const { success } = await emailCodeAddressLimiter.limit(sha256Hex(email));
    if (!success) return answer;
  } catch {
    /* Upstash unavailable — fail open, as the proxy does */
  }

  after(async () => {
    const { code } = await issueEmailCode(email, "add_email");
    try {
      await sendAddEmailCodeEmail(email, code);
    } catch (err) {
      console.error("[add email] Failed to send the code:", err);
    }
  });
  return answer;
}
