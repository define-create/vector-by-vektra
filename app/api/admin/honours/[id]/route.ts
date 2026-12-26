import { type NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { prisma } from "@/lib/db";
import { signedInAdmin } from "@/lib/admin-access";
import { closedClubReply } from "@/lib/services/closed-club";
import { hasEmail } from "@/lib/services/club-merge";
import { takeBackHonour } from "@/lib/services/honours";
import { honoursEmailNeededReply } from "../route";

// ---------------------------------------------------------------------------
// POST { action: "take_back" }: takes back an Honour given in the open Club
// (#90). It no longer shows anywhere. 404 for one given in another Club, or
// already taken back.
// ---------------------------------------------------------------------------

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await signedInAdmin();
  if (!admin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (admin.closed) return closedClubReply();
  if (!(await hasEmail(prisma, admin.userId))) return honoursEmailNeededReply();
  const body = (await req.json().catch(() => null)) as { action?: unknown } | null;
  if (body?.action !== "take_back") return NextResponse.json({ error: 'action must be "take_back"' }, { status: 400 });

  const { id } = await params;
  const done = await prisma.$transaction((tx) => takeBackHonour(tx, id, admin.clubId, admin.userId, new Date()));
  if (!done) return NextResponse.json({ error: "Not found" }, { status: 404 });
  revalidateTag("event", "default");
  revalidateTag("command-data", "default");
  return NextResponse.json({ ok: true });
}
