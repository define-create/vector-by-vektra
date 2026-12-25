import { type NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { FOUNDERS_CLUB_ID } from "@/lib/clubs";
import { isAdminOf } from "@/lib/services/club-roles";
import { parseBatch } from "@/lib/services/match-batch";
import { acceptDispute, namesMe, rejectDispute } from "@/lib/services/settle-dispute";

// ---------------------------------------------------------------------------
// POST /api/admin/disputes/[id]/settle — an Admin settles a Dispute (#48).
//
//   { action: "accept", keep? }                        as proposed
//   { action: "accept", result: { team1, team2, score }, keep? }   adjusted
//   { action: "reject" }
//
// `keep` accepts it although the same Match seems to be recorded already (409
// "duplicate_match" without it).
// ---------------------------------------------------------------------------

const LOG = "[POST /api/admin/disputes/[id]/settle]";

const badRequest = (message: string) => NextResponse.json({ error: "invalid_request", message }, { status: 400 });

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  // The real check: proxy.ts only reads the session's hint (#77).
  if (!session?.user?.id || !(await isAdminOf(prisma, session.user.id, FOUNDERS_CLUB_ID))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { id } = await params;

  const body = (await req.json().catch(() => null)) as { action?: unknown; result?: unknown; keep?: unknown } | null;
  if (body?.action !== "accept" && body?.action !== "reject") return badRequest("Accept or reject the Dispute.");

  try {
    if (body.action === "reject") return await rejectDispute(id, session.user.id);

    const keep = body.keep === true;
    if (body.result == null) return await acceptDispute(id, session.user.id, { keep });
    const parsed = parseBatch({ matches: [body.result] });
    if (!parsed.ok || namesMe(parsed.batch.matches[0]!)) {
      return badRequest("The right result needs two Teams of two Players, and a score.");
    }
    return await acceptDispute(id, session.user.id, { adjusted: parsed.batch.matches[0]!, keep });
  } catch (error) {
    console.error(`${LOG} Error:`, error);
    return NextResponse.json({ error: "failed", message: "The Dispute wasn’t settled. Try again." }, { status: 500 });
  }
}
