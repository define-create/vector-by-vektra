import { type NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { isCorrectionWindowOpen } from "@/lib/correction-window";
import { prisma } from "@/lib/db";
import { acceptDispute } from "@/lib/services/settle-dispute";
import { closedClubReply, settledReply } from "@/lib/replies";

// ---------------------------------------------------------------------------
// POST /api/disputes/[id]/accept — the Recorder of a disputed Match accepts the
// proposal while they can still fix the Match (#49).
//
// { keep? } accepts it although the same Match seems to be recorded already
// (409 "duplicate_match" without it). A Recorder can't adjust or reject: only
// an Admin can, with POST /api/admin/disputes/[id]/settle.
// ---------------------------------------------------------------------------

const LOG = "[POST /api/disputes/[id]/accept]";

const refuse = (status: number, error: string, message: string) => NextResponse.json({ error, message }, { status });

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const receivedAt = new Date();
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = session.user.id;
  const { id } = await params;

  const body = (await req.json().catch(() => null)) as { keep?: unknown; result?: unknown } | null;
  if (body?.result != null) {
    return refuse(400, "invalid_request", "Only an Admin can adjust a Dispute. You can accept it as it stands.");
  }

  try {
    const dispute = await prisma.dispute.findUnique({
      where: { id },
      select: { match: { select: { enteredByUserId: true, createdAt: true, club: { select: { closedAt: true } } } } },
    });
    if (!dispute) return refuse(404, "not_found", "Dispute not found.");
    if (dispute.match.club?.closedAt) return closedClubReply();
    if (dispute.match.enteredByUserId !== userId) {
      return refuse(403, "not_recorder", "Only the Match’s Recorder or an Admin can accept this.");
    }
    if (!isCorrectionWindowOpen(dispute.match.createdAt, receivedAt)) {
      return refuse(403, "window_closed", "You could accept this until midnight on the day you recorded the Match. An Admin will settle it.");
    }
    return settledReply(await acceptDispute(id, userId, { keep: body?.keep === true }));
  } catch (error) {
    console.error(`${LOG} Error:`, error);
    return refuse(500, "failed", "The Dispute wasn’t accepted. Try again.");
  }
}
