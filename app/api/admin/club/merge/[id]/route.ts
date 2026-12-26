import { type NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { prisma } from "@/lib/db";
import { signedInAdmin } from "@/lib/admin-access";
import { closedClubReply } from "@/lib/services/closed-club";
import { answerMergeRequest, emailMerged, CLUB_MERGE_REFUSALS } from "@/lib/services/club-merge";
import { emailNeededReply, hasEmail } from "@/lib/services/email-needed";
import { EMAIL_NEEDED } from "../route";

// ---------------------------------------------------------------------------
// POST { action }: answers a waiting Club merge request (#86) from the open
// Club. Its Admins "accept" or "decline" one made to it, and "withdraw" one
// it made. Accepting merges the other Club into this one at once, and needs
// an email. Each request is answered once.
// ---------------------------------------------------------------------------

export const ANSWERED = "This request was already answered or withdrawn.";

const ACTIONS = ["accept", "decline", "withdraw"] as const;
type Action = (typeof ACTIONS)[number];

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await signedInAdmin();
  if (!admin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;
  const body = (await req.json().catch(() => null)) as { action?: unknown } | null;
  const action = ACTIONS.find((a) => a === body?.action) as Action | undefined;
  if (!action) return NextResponse.json({ error: "Say accept, decline or withdraw." }, { status: 400 });

  if (action === "accept") {
    if (admin.closed) return closedClubReply();
    if (!(await hasEmail(prisma, admin.userId))) return emailNeededReply(EMAIL_NEEDED);
  }

  const result = await prisma.$transaction((tx) =>
    answerMergeRequest(tx, { requestId: id, clubId: admin.clubId, byUserId: admin.userId, action }, new Date()),
  );
  switch (result.outcome) {
    case "not_found":
      return NextResponse.json({ error: "Request not found" }, { status: 404 });
    case "answered":
      return NextResponse.json({ error: ANSWERED }, { status: 409 });
    case "declined":
    case "withdrawn":
      return NextResponse.json({ outcome: result.outcome });
    case "merged":
      revalidateTag("command-data", "default");
      await emailMerged(result.emails);
      return NextResponse.json({ outcome: "merged" });
    default:
      return NextResponse.json({ error: CLUB_MERGE_REFUSALS[result.outcome] }, { status: 409 });
  }
}
