import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { signedInAdmin } from "@/lib/admin-access";
import { closeClub } from "@/lib/services/club-lifecycle";

// ---------------------------------------------------------------------------
// POST: closes the open Club (#85), which makes it read-only: no recording,
// Events, Rosters or role changes. Its history stays. Admins only. Closing
// it twice answers the same. The Founders Club isn't closed.
// ---------------------------------------------------------------------------

export async function POST() {
  const admin = await signedInAdmin();
  if (!admin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const result = await prisma.$transaction((tx) => closeClub(tx, admin.clubId, admin.userId, new Date()));
  if (result === "founders") return NextResponse.json({ error: "The Founders Club can't be closed." }, { status: 409 });
  return NextResponse.json({ ok: true });
}
