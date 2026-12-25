// POST /api/account/open-club { clubId }: switches the Account's open Club
// (#78), from the switcher at the top of the screen.

import { type NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { openClub } from "@/lib/services/open-club";

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { clubId?: unknown } | null;
  if (typeof body?.clubId !== "string" || !body.clubId) {
    return NextResponse.json({ error: "clubId is required" }, { status: 400 });
  }

  if ((await openClub(prisma, userId, body.clubId)) === "not_yours") {
    return NextResponse.json({ error: "You aren't in that Club." }, { status: 403 });
  }
  return NextResponse.json({ ok: true });
}
