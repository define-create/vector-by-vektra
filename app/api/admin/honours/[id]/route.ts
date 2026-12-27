import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { signedInAdmin } from "@/lib/admin-access";
import { closedClubReply } from "@/lib/services/closed-club";
import { emailNeededReply, hasEmail } from "@/lib/services/email-needed";
import { takeBackHonour } from "@/lib/services/honours";
import { revalidateBadges } from "@/lib/revalidate-badges";
import { HONOURS_EMAIL_NEEDED } from "../route";

// ---------------------------------------------------------------------------
// POST { action: "take_back" }: takes back an Honour given in the open Club
// (#90). It no longer shows anywhere. 404 for one given in another Club, or
// already taken back.
// ---------------------------------------------------------------------------

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await signedInAdmin();
  if (!admin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (admin.closed) return closedClubReply();
  if (!(await hasEmail(prisma, admin.userId))) return emailNeededReply(HONOURS_EMAIL_NEEDED);
  const body = (await req.json().catch(() => null)) as { action?: unknown } | null;
  if (body?.action !== "take_back") return NextResponse.json({ error: 'action must be "take_back"' }, { status: 400 });

  const { id } = await params;
  const takenBack = await prisma.$transaction((tx) =>
    takeBackHonour(tx, { id, clubId: admin.clubId, byUserId: admin.userId }, new Date()),
  );
  if (!takenBack) return NextResponse.json({ error: "Not found" }, { status: 404 });
  revalidateBadges();
  return NextResponse.json({ ok: true });
}
