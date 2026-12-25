import { NextResponse } from "next/server";
import { signedInAdmin } from "@/lib/admin-access";
import { listOpenDisputes } from "@/lib/services/disputes";

// ---------------------------------------------------------------------------
// GET /api/admin/disputes — the open Club's open Disputes, the oldest first
// (#48, #82).
// ---------------------------------------------------------------------------

export async function GET() {
  const admin = await signedInAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return NextResponse.json({ disputes: await listOpenDisputes({}, admin.clubId) });
}
