import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { FOUNDERS_CLUB_ID } from "@/lib/clubs";
import { isAdminOf } from "@/lib/services/club-roles";
import { listOpenDisputes } from "@/lib/services/disputes";

// ---------------------------------------------------------------------------
// GET /api/admin/disputes — every open Dispute, the oldest first (#48).
// ---------------------------------------------------------------------------

export async function GET() {
  const session = await getServerSession(authOptions);
  // The real check: proxy.ts only reads the session's hint (#77).
  if (!session?.user?.id || !(await isAdminOf(prisma, session.user.id, FOUNDERS_CLUB_ID))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return NextResponse.json({ disputes: await listOpenDisputes() });
}
