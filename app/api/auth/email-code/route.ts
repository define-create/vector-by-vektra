// Asks for a sign-in code (#54). The answer is always the same, and it comes
// before the Account is looked up, so neither its words nor its timing tell
// whether an email has an Account. The proxy limits requests per IP; this
// limits codes per address.

import crypto from "crypto";
import { type NextRequest, NextResponse, after } from "next/server";
import { prisma } from "@/lib/db";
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
    const user = await prisma.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
      select: { id: true },
    });
    if (!user) return;

    const { code } = await issueEmailCode(email, "sign_in");
    try {
      await sendSignInCodeEmail(email, code);
    } catch (err) {
      console.error("[email-code] Failed to send the code:", err);
    }
  });
  return answer;
}
