// A Guest adds an email with the code it was sent (#63, #65). The code must be
// one sent to add an email. What the email means for the Guest is decided by
// the add-email service; this answers with what happened and a one-time
// sign-in token for the Account the phone now uses, and forgets the Guest's
// device secret. The screen behind stays as it was.

import { type NextRequest, NextResponse, after } from "next/server";
import { revalidateTag } from "next/cache";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { sendMergeNoticeEmail } from "@/lib/email";
import { GUEST_COOKIE } from "@/lib/guests";
import { addEmailToGuest, isAddableEmail, liveGuest } from "@/lib/services/add-email";
import { issueEmailCode, normaliseEmail, proveEmailToAdd } from "@/lib/services/sign-in";

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!(await liveGuest(session.user.id))) {
    return NextResponse.json({ error: "Only a Guest adds an email this way." }, { status: 403 });
  }

  const body = (await req.json().catch(() => null)) as { email?: unknown; code?: unknown } | null;
  const email = typeof body?.email === "string" ? normaliseEmail(body.email) : "";
  const code = typeof body?.code === "string" ? body.code : "";
  if (!isAddableEmail(email) || !(await proveEmailToAdd(email, code))) {
    return NextResponse.json({ error: "That code didn't work. Check it, or send a new one." }, { status: 400 });
  }

  const result = await addEmailToGuest(session.user.id, email);
  if (!result.ok) return NextResponse.json({ error: result.message }, { status: 409 });

  // The code just proved this email, so the phone may sign in to its Account.
  const { token } = await issueEmailCode(result.signInEmail, "sign_in");

  const notice = result.mergeNotice;
  if (notice) {
    after(async () => {
      try {
        await sendMergeNoticeEmail(notice);
      } catch (err) {
        console.error("[add email] Failed to send the merge notice:", err);
      }
    });
  }
  revalidateTag("command", "default");
  revalidateTag("command-data", "default");

  const res = NextResponse.json({ outcome: result.outcome, message: result.message, signInToken: token });
  res.cookies.delete(GUEST_COOKIE);
  return res;
}
