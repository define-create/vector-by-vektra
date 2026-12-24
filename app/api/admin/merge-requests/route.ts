import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { listWaitingMergeRequests } from "@/lib/services/merge-requests";

// ---------------------------------------------------------------------------
// GET /api/admin/merge-requests — the merge review requests waiting for an
// Admin, the oldest first, each with both Players and their Matches (#64).
// ---------------------------------------------------------------------------

export async function GET() {
  const session = await getServerSession(authOptions);
  // proxy.ts already enforces admin — this is defense in depth
  if (!session?.user?.id || session.user.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return NextResponse.json({ requests: await listWaitingMergeRequests() });
}
