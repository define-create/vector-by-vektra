import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { signedInAdmin } from "@/lib/admin-access";
import { currentJoinLink, replaceJoinLink } from "@/lib/services/join-link";
import { closedClubReply } from "@/lib/services/closed-club-reply";

// ---------------------------------------------------------------------------
// The open Club's join link (#59, #78). Its Admins only. Both answer
// { clubId, clubName, url, shared }.
//
//   GET    the current link
//   POST   replaces it: the old link stops working at once
// ---------------------------------------------------------------------------

const forbidden = () => NextResponse.json({ error: "Forbidden" }, { status: 403 });
const notFound = () => NextResponse.json({ error: "Club not found" }, { status: 404 });

export async function GET() {
  const admin = await signedInAdmin();
  if (!admin) return forbidden();
  const link = await currentJoinLink(prisma, admin.clubId, new Date());
  return link ? NextResponse.json(link) : notFound();
}

export async function POST() {
  const admin = await signedInAdmin();
  if (!admin) return forbidden();
  if (admin.closed) return closedClubReply();
  const link = await replaceJoinLink(prisma, admin.clubId, new Date());
  return link ? NextResponse.json(link) : notFound();
}
