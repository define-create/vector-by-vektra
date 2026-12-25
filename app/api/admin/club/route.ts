import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { prisma } from "@/lib/db";
import { FOUNDERS_CLUB_ID } from "@/lib/clubs";
import { deleteClub } from "@/lib/services/club-lifecycle";
import { runRecompute } from "@/lib/services/recompute";
import { signedInAdmin } from "@/lib/admin-access";
import { CLUB_NAME_RULE, MAX_CLUB_NAME_LENGTH, tidyName } from "@/lib/names";
import { closedClubReply } from "@/lib/services/closed-club-reply";

// ---------------------------------------------------------------------------
// The open Club, for its Admins and the Vector Team.
//
// GET: { name, closed, matches, mayDelete, mayClose } for the Club screen (#85).
// `matches` counts those not Void. An Admin may delete a Club with none; the
// Vector Team may delete one with Matches too. The Founders Club is never
// closed or deleted.
//
// DELETE: deletes the open Club (#85). Its Matches are voided, and Ratings
// recalculated, when the Vector Team deletes one that has them.
//
// PATCH { name }: renames the open Club (#84). Its Admins only, and only
// until its join link is first copied or shared, so a Club named after its
// creator is fixed before anyone else sees it. Answers { clubName }.

export const ALREADY_SHARED = "Its link was already shared, so the Club keeps its name.";
// ---------------------------------------------------------------------------

export const HAS_MATCHES = "A Club with Matches can't be deleted. Close it instead: its history stays.";

const forbidden = () => NextResponse.json({ error: "Forbidden" }, { status: 403 });

export async function GET() {
  const admin = await signedInAdmin();
  if (!admin) return forbidden();
  const [club, matches] = await Promise.all([
    prisma.club.findUnique({ where: { id: admin.clubId }, select: { name: true } }),
    prisma.match.count({ where: { clubId: admin.clubId, voidedAt: null } }),
  ]);
  const founders = admin.clubId === FOUNDERS_CLUB_ID;
  const mayDelete = !founders && (matches === 0 || admin.vectorTeam);
  return NextResponse.json({ name: club?.name ?? "", closed: admin.closed, matches, mayDelete, mayClose: !founders });
}

export async function DELETE() {
  const admin = await signedInAdmin();
  if (!admin) return forbidden();
  const result = await prisma.$transaction((tx) =>
    deleteClub(tx, { clubId: admin.clubId, byUserId: admin.userId, vectorTeam: admin.vectorTeam }, new Date()),
  );
  if (result.outcome !== "deleted") {
    if (result.outcome === "not_found") return NextResponse.json({ error: "Club not found" }, { status: 404 });
    const error = result.outcome === "founders" ? "The Founders Club can't be deleted." : HAS_MATCHES;
    return NextResponse.json({ error }, { status: 409 });
  }

  // Voided Matches change every Rating replayed after them. A failed
  // recompute doesn't undo the deletion: the nightly one catches up.
  if (result.voided > 0) {
    try {
      await runRecompute("admin", "auto: club deleted");
    } catch (err) {
      console.error("[DELETE /api/admin/club] Recompute failed:", err);
    }
  }
  revalidateTag("command-data", "default");
  return NextResponse.json({ ok: true, voided: result.voided });
}

export async function PATCH(req: NextRequest) {
  const admin = await signedInAdmin();
  if (!admin) return forbidden();
  if (admin.closed) return closedClubReply();

  const body = (await req.json().catch(() => null)) as { name?: unknown } | null;
  const name = tidyName(body?.name, MAX_CLUB_NAME_LENGTH);
  if (!name) return NextResponse.json({ error: CLUB_NAME_RULE }, { status: 400 });

  const { count } = await prisma.club.updateMany({ where: { id: admin.clubId, joinLinkSharedAt: null }, data: { name } });
  if (count === 0) return NextResponse.json({ error: ALREADY_SHARED }, { status: 409 });
  return NextResponse.json({ clubName: name });
}
