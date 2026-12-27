import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { signedInAdmin } from "@/lib/admin-access";
import { listRecordedTwice } from "@/lib/services/recorded-twice";
import { forbiddenReply } from "@/lib/replies";

// ---------------------------------------------------------------------------
// GET: { pairs } — the open Club's "Recorded twice?" Matches (#87): two live
// Matches with the same Teams, Club Day and score, found after a Club merge
// or an approved merge review. Each pair is { id, copies: [two Matches] }.
// Its Admins Void one with the usual Void, or keep both (./[id]).
// ---------------------------------------------------------------------------

export async function GET() {
  const admin = await signedInAdmin();
  if (!admin) return forbiddenReply();
  return NextResponse.json({ pairs: await listRecordedTwice(prisma, admin.clubId) });
}
