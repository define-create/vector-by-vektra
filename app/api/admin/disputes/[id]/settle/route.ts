import { type NextRequest, NextResponse } from "next/server";
import { signedInAdmin } from "@/lib/admin-access";
import { parseBatch } from "@/lib/services/match-batch";
import { acceptDispute, namesMe, rejectDispute } from "@/lib/services/settle-dispute";
import { closedClubReply, forbiddenReply, settledReply } from "@/lib/replies";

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
  const admin = await signedInAdmin();
  if (!admin) {
    return forbiddenReply();
  }
  if (admin.closed) return closedClubReply();
  const { userId: adminId, clubId: inClub } = admin;
  const { id } = await params;

  const body = (await req.json().catch(() => null)) as { action?: unknown; result?: unknown; keep?: unknown } | null;
  if (body?.action !== "accept" && body?.action !== "reject") return badRequest("Accept or reject the Dispute.");

  try {
    // Only the open Club's Disputes (#82).
    if (body.action === "reject") return settledReply(await rejectDispute(id, adminId, { inClub }));

    const keep = body.keep === true;
    if (body.result == null) return settledReply(await acceptDispute(id, adminId, { keep, inClub }));
    const parsed = parseBatch({ matches: [body.result] });
    if (!parsed.ok || namesMe(parsed.batch.matches[0]!)) {
      return badRequest("The right result needs two Teams of two Players, and a score.");
    }
    return settledReply(await acceptDispute(id, adminId, { adjusted: parsed.batch.matches[0]!, keep, inClub }));
  } catch (error) {
    console.error(`${LOG} Error:`, error);
    return NextResponse.json({ error: "failed", message: "The Dispute wasn’t settled. Try again." }, { status: 500 });
  }
}
