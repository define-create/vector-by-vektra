import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { signedInAdmin } from "@/lib/admin-access";
import { CLUB_NAME_RULE, MAX_CLUB_NAME_LENGTH, tidyName } from "@/lib/names";

// ---------------------------------------------------------------------------
// PATCH { name }: renames the open Club (#84). Its Admins only. The share
// screen offers it before the join link is first shared, so a Club named
// after its creator can be fixed before anyone else sees it.
// Answers { clubName }.
// ---------------------------------------------------------------------------

export async function PATCH(req: NextRequest) {
  const admin = await signedInAdmin();
  if (!admin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = (await req.json().catch(() => null)) as { name?: unknown } | null;
  const name = tidyName(body?.name, MAX_CLUB_NAME_LENGTH);
  if (!name) return NextResponse.json({ error: CLUB_NAME_RULE }, { status: 400 });

  const club = await prisma.club.update({ where: { id: admin.clubId }, data: { name }, select: { name: true } });
  return NextResponse.json({ clubName: club.name });
}
