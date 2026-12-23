import { type NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { grantScorekeeper, listScorekeepers, removeScorekeeper } from "@/lib/services/scorekeepers";

// ---------------------------------------------------------------------------
// Scorekeepers (#40). Admins only. Every method answers with the list as it now
// is: { scorekeepers }.
//
//   GET
//   POST   { userId }   gives the permission
//   DELETE ?userId=     removes it
// ---------------------------------------------------------------------------

async function adminUserId(): Promise<string | null> {
  const session = await getServerSession(authOptions);
  return session?.user?.role === "admin" ? session.user.id : null;
}

const refuse = (status: number, error: string) => NextResponse.json({ error }, { status });
const forbidden = () => refuse(403, "Forbidden");
const listReply = async () => NextResponse.json({ scorekeepers: await listScorekeepers(prisma, new Date()) });

export async function GET() {
  if (!(await adminUserId())) return forbidden();
  return listReply();
}

export async function POST(req: NextRequest) {
  const adminId = await adminUserId();
  if (!adminId) return forbidden();

  const body = (await req.json().catch(() => null)) as { userId?: unknown } | null;
  const userId = body?.userId;
  if (typeof userId !== "string" || !userId) return refuse(400, "userId is required");

  const result = await prisma.$transaction((tx) => grantScorekeeper(tx, userId, adminId, new Date()));
  if (result === "not_found") return refuse(404, "This Account doesn't exist any more.");
  if (result === "is_admin") return refuse(409, "Admins can already record any Match.");
  if (result === "is_guest") return refuse(409, "A Guest can't be a Scorekeeper until they add an email.");
  return listReply();
}

export async function DELETE(req: NextRequest) {
  const adminId = await adminUserId();
  if (!adminId) return forbidden();

  const userId = req.nextUrl.searchParams.get("userId");
  if (!userId) return refuse(400, "userId is required");

  // Already removed by another Admin: the same result.
  await prisma.$transaction((tx) => removeScorekeeper(tx, userId, adminId));
  return listReply();
}
