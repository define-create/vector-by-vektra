import { type NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { normaliseName } from "@/lib/name-key";
import { ensureEvent } from "@/lib/services/event-record";
import { getEventData } from "@/lib/services/events";

// Public (auth-required) event data endpoint — no admin role check.

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const tag = req.nextUrl.searchParams.get("tag");

  if (!tag || tag.trim() === "") {
    return NextResponse.json({ error: "tag is required" }, { status: 400 });
  }

  const data = await getEventData(tag.trim());
  return NextResponse.json(data);
}

// POST /api/events { name }: creates an Event ahead of its first Match. Any
// Account can. If the name is taken, ignoring case and spaces, it answers with
// the existing Event's name.

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as { name?: unknown } | null;
  const name = typeof body?.name === "string" ? normaliseName(body.name) : "";
  if (!name) {
    return NextResponse.json({ error: "name is required" }, { status: 400 });
  }

  return NextResponse.json({ event: await ensureEvent(prisma, name, session.user.id) });
}
