import { NextResponse } from "next/server";
import { FOUNDERS_CLUB_ID } from "@/lib/clubs";
import { signedInAdminOf } from "@/lib/admin-access";
import { listOpenDisputes } from "@/lib/services/disputes";

// ---------------------------------------------------------------------------
// GET /api/admin/disputes — every open Dispute, the oldest first (#48).
// ---------------------------------------------------------------------------

export async function GET() {
  const adminId = await signedInAdminOf(FOUNDERS_CLUB_ID);
  if (!adminId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return NextResponse.json({ disputes: await listOpenDisputes() });
}
