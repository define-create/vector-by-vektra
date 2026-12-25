// "Start your club, coming soon" (#76): keeps an organizer's email so they
// hear when starting a Club is ready. Leaving it twice keeps it once, and it
// never makes an Account. Public; the proxy limits it per IP.

import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { normaliseEmail } from "@/lib/services/sign-in";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INVALID = { error: "Enter a valid email." };

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { email?: unknown } | null;
  const email = typeof body?.email === "string" ? normaliseEmail(body.email) : "";
  if (!EMAIL.test(email)) return NextResponse.json(INVALID, { status: 400 });

  await prisma.waitlistEntry.upsert({ where: { email }, create: { email }, update: {} });
  return NextResponse.json({ message: "Thanks. We'll email you when you can start your club." });
}
