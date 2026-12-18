import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { listOpenDisputes } from "@/lib/services/disputes";

// ---------------------------------------------------------------------------
// GET /api/admin/disputes — every open Dispute, the oldest first (#48).
// ---------------------------------------------------------------------------

export async function GET() {
  const session = await getServerSession(authOptions);
  // proxy.ts already enforces admin — this is defense in depth
  if (!session?.user?.id || session.user.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return NextResponse.json({ disputes: await listOpenDisputes() });
}
