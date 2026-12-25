import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { signedInAdmin } from "@/lib/admin-access";
import { closedClubReply } from "@/lib/services/closed-club";
import { keepBoth } from "@/lib/services/recorded-twice";

// ---------------------------------------------------------------------------
// POST { action: "keep" }: keeps both Matches of a "Recorded twice?" pair
// (#87), so it isn't listed again. To Void one instead, use the Void route.
// 404 for a pair in another Club, or already kept.
// ---------------------------------------------------------------------------

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await signedInAdmin();
  if (!admin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (admin.closed) return closedClubReply();
  const body = (await req.json().catch(() => null)) as { action?: unknown } | null;
  if (body?.action !== "keep") return NextResponse.json({ error: 'action must be "keep"' }, { status: 400 });

  const { id } = await params;
  if (!(await keepBoth(prisma, id, admin.clubId, admin.userId, new Date()))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
