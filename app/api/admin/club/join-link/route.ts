import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { FOUNDERS_CLUB_ID } from "@/lib/clubs";
import { currentJoinLink, replaceJoinLink } from "@/lib/services/join-link";

// ---------------------------------------------------------------------------
// The Club's join link (#59). Admins only. Both answer { clubName, url }.
// Until Club mode (part 6 of #53), it's the Founders Club's link.
//
//   GET    the current link
//   POST   replaces it: the old link stops working at once
// ---------------------------------------------------------------------------

async function isAdmin(): Promise<boolean> {
  const session = await getServerSession(authOptions);
  return session?.user?.role === "admin";
}

const forbidden = () => NextResponse.json({ error: "Forbidden" }, { status: 403 });
const notFound = () => NextResponse.json({ error: "Club not found" }, { status: 404 });

export async function GET() {
  if (!(await isAdmin())) return forbidden();
  const link = await currentJoinLink(prisma, FOUNDERS_CLUB_ID, new Date());
  return link ? NextResponse.json(link) : notFound();
}

export async function POST() {
  if (!(await isAdmin())) return forbidden();
  const link = await replaceJoinLink(prisma, FOUNDERS_CLUB_ID, new Date());
  return link ? NextResponse.json(link) : notFound();
}
