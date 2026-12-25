import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { signedInAdmin } from "@/lib/admin-access";
import { CLUB_NAME_RULE, MAX_CLUB_NAME_LENGTH, tidyName } from "@/lib/names";

// ---------------------------------------------------------------------------
// PATCH { name }: renames the open Club (#84). Its Admins only, and only
// until its join link is first copied or shared, so a Club named after its
// creator is fixed before anyone else sees it. Answers { clubName }.

export const ALREADY_SHARED = "Its link was already shared, so the Club keeps its name.";
// ---------------------------------------------------------------------------

export async function PATCH(req: NextRequest) {
  const admin = await signedInAdmin();
  if (!admin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = (await req.json().catch(() => null)) as { name?: unknown } | null;
  const name = tidyName(body?.name, MAX_CLUB_NAME_LENGTH);
  if (!name) return NextResponse.json({ error: CLUB_NAME_RULE }, { status: 400 });

  const { count } = await prisma.club.updateMany({ where: { id: admin.clubId, joinLinkSharedAt: null }, data: { name } });
  if (count === 0) return NextResponse.json({ error: ALREADY_SHARED }, { status: 409 });
  return NextResponse.json({ clubName: name });
}
