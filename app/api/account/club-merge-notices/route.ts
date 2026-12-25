import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { markMergeNoticesSeen } from "@/lib/services/club-merge";

// ---------------------------------------------------------------------------
// POST: the Account has seen its "<B> is now part of <A>" notices (#86), so
// Home doesn't show them again.
// ---------------------------------------------------------------------------

export async function POST() {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  await markMergeNoticesSeen(prisma, userId, new Date());
  return NextResponse.json({ ok: true });
}
