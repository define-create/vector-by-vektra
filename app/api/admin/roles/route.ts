import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { signedInAdmin } from "@/lib/admin-access";
import { giveRole, listRoles, removeRole, type ClubRoleKind } from "@/lib/services/club-roles";
import { closedClubReply } from "@/lib/services/closed-club-reply";

// ---------------------------------------------------------------------------
// Club roles (#77): an Admin of the open Club (#78), or the Vector Team, gives
// and removes Admin and Scorekeeper in it.
// Every method answers with the lists as they now are: { admins, scorekeepers }.
//
//   GET
//   POST   { userId, role }   gives the role ("admin" or "scorekeeper")
//   DELETE ?userId=&role=     removes it
// ---------------------------------------------------------------------------

const refuse = (status: number, error: string) => NextResponse.json({ error }, { status });
const forbidden = () => refuse(403, "Forbidden");
const listReply = async (clubId: string) => NextResponse.json(await listRoles(prisma, clubId, new Date()));

const isRole = (v: unknown): v is ClubRoleKind => v === "admin" || v === "scorekeeper";

export async function GET() {
  const admin = await signedInAdmin();
  if (!admin) return forbidden();
  return listReply(admin.clubId);
}

export async function POST(req: NextRequest) {
  const admin = await signedInAdmin();
  if (!admin) return forbidden();
  if (admin.closed) return closedClubReply();
  const { userId: byUserId, clubId } = admin;

  const body = (await req.json().catch(() => null)) as { userId?: unknown; role?: unknown } | null;
  const userId = body?.userId;
  const role = body?.role;
  if (typeof userId !== "string" || !userId) return refuse(400, "userId is required");
  if (!isRole(role)) return refuse(400, "role must be admin or scorekeeper");

  const result = await prisma.$transaction((tx) => giveRole(tx, { clubId, userId, role, byUserId }, new Date()));
  if (result === "not_found") return refuse(404, "This Account doesn't exist any more.");
  if (result === "is_guest") return refuse(409, "A Guest can't be an Admin or Scorekeeper until they add an email.");
  if (result === "is_admin") return refuse(409, "Admins can already record any Match.");
  return listReply(clubId);
}

export async function DELETE(req: NextRequest) {
  const admin = await signedInAdmin();
  if (!admin) return forbidden();
  if (admin.closed) return closedClubReply();
  const { userId: byUserId, clubId } = admin;

  const userId = req.nextUrl.searchParams.get("userId");
  const role = req.nextUrl.searchParams.get("role");
  if (!userId) return refuse(400, "userId is required");
  if (!isRole(role)) return refuse(400, "role must be admin or scorekeeper");

  // Already removed by another Admin: the same result.
  const result = await prisma.$transaction((tx) => removeRole(tx, { clubId, userId, role, byUserId }));
  if (result === "last_admin") return refuse(409, "The Club always needs an Admin. Make someone else an Admin first.");
  return listReply(clubId);
}
