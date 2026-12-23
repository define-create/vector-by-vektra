// Asks for a sign-in code and link (#54, #55). Every email gets one: for an
// email with no Account, using it makes one (#56). The answer is always the
// same and comes before anything is made or sent. The proxy limits requests
// per IP; this limits codes per address.

import crypto from "crypto";
import { type NextRequest, NextResponse, after } from "next/server";
import { sendSignInCodeEmail } from "@/lib/email";
import { emailCodeAddressLimiter } from "@/lib/rate-limit";
import { issueEmailCode, normaliseEmail } from "@/lib/services/sign-in";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Enter your email." }, { status: 400 });
  }

  const raw = (body as { email?: unknown })?.email;
  const email = typeof raw === "string" ? normaliseEmail(raw) : "";
  if (!EMAIL.test(email)) {
    return NextResponse.json({ error: "Enter a valid email." }, { status: 400 });
  }

  const answer = NextResponse.json({ message: "Check your email." });

  try {
    const addressKey = crypto.createHash("sha256").update(email).digest("hex");
    const { success } = await emailCodeAddressLimiter.limit(addressKey);
    if (!success) return answer;
  } catch {
    /* Upstash unavailable — fail open, as the proxy does */
  }

  after(async () => {
    const { code, token } = await issueEmailCode(email, "sign_in");
    try {
      await sendSignInCodeEmail(email, code, token);
    } catch (err) {
      console.error("[email-code] Failed to send the code:", err);
    }
  });
  return answer;
}
