import { type NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { openClubIdOf } from "@/lib/services/open-club";
import { sharePodium } from "@/lib/services/podium-share";

// POST /api/events/share { tag }: shares the Event's Podium in the open Club
// as a frozen link (#106). Only a Player who played in the Event can.

const REFUSED = {
  no_matches: { status: 404, error: "This Event has no Matches yet." },
  not_in_event: { status: 403, error: "Only a Player who played in this Event can share its Podium." },
} as const;

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as { tag?: unknown } | null;
  const tag = typeof body?.tag === "string" ? body.tag.trim() : "";
  if (!tag) {
    return NextResponse.json({ error: "tag is required" }, { status: 400 });
  }

  const clubId = await openClubIdOf(prisma, session.user.id);
  const result = await sharePodium(session.user.id, clubId, tag);
  if (!result.ok) {
    const { status, error } = REFUSED[result.reason];
    return NextResponse.json({ error }, { status });
  }
  return NextResponse.json({ token: result.token, url: `/p/${result.token}` });
}
