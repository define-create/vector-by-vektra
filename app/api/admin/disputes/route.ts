import { NextResponse } from "next/server";
import { signedInAdmin } from "@/lib/admin-access";
import { listOpenDisputes } from "@/lib/services/disputes";

// ---------------------------------------------------------------------------
// GET /api/admin/disputes — every open Dispute, the oldest first (#48).
// ---------------------------------------------------------------------------

export async function GET() {
  const adminId = (await signedInAdmin())?.userId ?? null;
  if (!adminId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return NextResponse.json({ disputes: await listOpenDisputes() });
}
