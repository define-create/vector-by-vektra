import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { FOUNDERS_CLUB_ID } from "@/lib/clubs";
import { isAdminOf } from "@/lib/services/club-roles";
import { listWaitingMergeRequests } from "@/lib/services/merge-requests";

// ---------------------------------------------------------------------------
// GET /api/admin/merge-requests — the merge review requests waiting for an
// Admin, the oldest first, each with both Players and their Matches (#64).
// ---------------------------------------------------------------------------

export async function GET() {
  const session = await getServerSession(authOptions);
  // The real check: proxy.ts only reads the session's hint (#77).
  if (!session?.user?.id || !(await isAdminOf(prisma, session.user.id, FOUNDERS_CLUB_ID))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return NextResponse.json({ requests: await listWaitingMergeRequests() });
}
