import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { signedInAdminOf } from "@/lib/admin-access";
import { FOUNDERS_CLUB_ID } from "@/lib/clubs";

// ---------------------------------------------------------------------------
// GET /api/admin/recompute/runs
// Admin: list the most recent 20 rating runs (for the recompute status page).
// ---------------------------------------------------------------------------

export async function GET() {
  if (!(await signedInAdminOf(FOUNDERS_CLUB_ID))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const runs = await prisma.ratingRun.findMany({
    orderBy: { startedAt: "desc" },
    take: 20,
  });

  return NextResponse.json({ runs });
}
