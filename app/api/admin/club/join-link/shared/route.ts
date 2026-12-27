import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { signedInAdmin } from "@/lib/admin-access";
import { noteJoinLinkShared } from "@/lib/services/join-link";
import { forbiddenReply } from "@/lib/replies";

// ---------------------------------------------------------------------------
// POST: the open Club's join link was copied or shared (#84). Its Admins only.
// Answers { first }: whether this was the first time. From then on the share
// screen no longer offers to rename the Club.
// ---------------------------------------------------------------------------

export async function POST() {
  const admin = await signedInAdmin();
  if (!admin) return forbiddenReply();
  const first = await noteJoinLinkShared(prisma, admin.clubId, new Date());
  return NextResponse.json({ first });
}
