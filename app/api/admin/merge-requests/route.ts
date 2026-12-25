import { NextResponse } from "next/server";
import { signedInAdmin } from "@/lib/admin-access";
import { listWaitingMergeRequests } from "@/lib/services/merge-requests";

// ---------------------------------------------------------------------------
// GET /api/admin/merge-requests — the merge review requests waiting for an
// Admin, the oldest first, each with both Players and their Matches (#64):
// the open Club's, and for the Vector Team those of Players in no shared Club
// (#82).
// ---------------------------------------------------------------------------

export async function GET() {
  const admin = await signedInAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return NextResponse.json({ requests: await listWaitingMergeRequests(admin) });
}
