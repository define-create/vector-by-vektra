// POST /api/account/leave-club { clubId }: the Account leaves a Club (#85).
// Its Player's membership and its roles there end; its Matches stay. The
// Club's last Admin can't leave. It can come back only with the join link.

import { type NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { leaveClub } from "@/lib/services/club-lifecycle";

export const LAST_ADMIN_LEAVING = "You're this Club's only Admin. Make someone else an Admin before you leave.";

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { clubId?: unknown } | null;
  if (typeof body?.clubId !== "string" || !body.clubId) {
    return NextResponse.json({ error: "clubId is required" }, { status: 400 });
  }
  const clubId = body.clubId;

  const result = await prisma.$transaction((tx) => leaveClub(tx, clubId, userId, new Date()));
  if (result === "not_in_club") return NextResponse.json({ error: "You aren't in that Club." }, { status: 404 });
  if (result === "last_admin") return NextResponse.json({ error: LAST_ADMIN_LEAVING }, { status: 409 });
  return NextResponse.json({ ok: true });
}
