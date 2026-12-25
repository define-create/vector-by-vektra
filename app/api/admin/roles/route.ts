import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { signedInAdminOf } from "@/lib/admin-access";
import { FOUNDERS_CLUB_ID } from "@/lib/clubs";
import { giveRole, listRoles, removeRole, type ClubRoleKind } from "@/lib/services/club-roles";

// ---------------------------------------------------------------------------
// Club roles (#77): an Admin of the Club gives and removes Admin and
// Scorekeeper in it. Until the open Club exists, that's the Founders Club.
// Every method answers with the lists as they now are: { admins, scorekeepers }.
//
//   GET
//   POST   { userId, role }   gives the role ("admin" or "scorekeeper")
//   DELETE ?userId=&role=     removes it
// ---------------------------------------------------------------------------

const CLUB_ID = FOUNDERS_CLUB_ID;

const refuse = (status: number, error: string) => NextResponse.json({ error }, { status });
const forbidden = () => refuse(403, "Forbidden");
const listReply = async () => NextResponse.json(await listRoles(prisma, CLUB_ID, new Date()));

const isRole = (v: unknown): v is ClubRoleKind => v === "admin" || v === "scorekeeper";

export async function GET() {
  if (!(await signedInAdminOf(CLUB_ID))) return forbidden();
  return listReply();
}

export async function POST(req: NextRequest) {
  const byUserId = await signedInAdminOf(CLUB_ID);
  if (!byUserId) return forbidden();

  const body = (await req.json().catch(() => null)) as { userId?: unknown; role?: unknown } | null;
  const userId = body?.userId;
  const role = body?.role;
  if (typeof userId !== "string" || !userId) return refuse(400, "userId is required");
  if (!isRole(role)) return refuse(400, "role must be admin or scorekeeper");

  const result = await prisma.$transaction((tx) => giveRole(tx, { clubId: CLUB_ID, userId, role, byUserId }, new Date()));
  if (result === "not_found") return refuse(404, "This Account doesn't exist any more.");
  if (result === "is_guest") return refuse(409, "A Guest can't be an Admin or Scorekeeper until they add an email.");
  if (result === "is_admin") return refuse(409, "Admins can already record any Match.");
  return listReply();
}

export async function DELETE(req: NextRequest) {
  const byUserId = await signedInAdminOf(CLUB_ID);
  if (!byUserId) return forbidden();

  const userId = req.nextUrl.searchParams.get("userId");
  const role = req.nextUrl.searchParams.get("role");
  if (!userId) return refuse(400, "userId is required");
  if (!isRole(role)) return refuse(400, "role must be admin or scorekeeper");

  // Already removed by another Admin: the same result.
  const result = await prisma.$transaction((tx) => removeRole(tx, { clubId: CLUB_ID, userId, role, byUserId }));
  if (result === "last_admin") return refuse(409, "The Club always needs an Admin. Make someone else an Admin first.");
  return listReply();
}
