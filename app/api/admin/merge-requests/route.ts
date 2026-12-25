import { NextResponse } from "next/server";
import { FOUNDERS_CLUB_ID } from "@/lib/clubs";
import { signedInAdminOf } from "@/lib/admin-access";
import { listWaitingMergeRequests } from "@/lib/services/merge-requests";

// ---------------------------------------------------------------------------
// GET /api/admin/merge-requests — the merge review requests waiting for an
// Admin, the oldest first, each with both Players and their Matches (#64).
// ---------------------------------------------------------------------------

export async function GET() {
  const adminId = await signedInAdminOf(FOUNDERS_CLUB_ID);
  if (!adminId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return NextResponse.json({ requests: await listWaitingMergeRequests() });
}
