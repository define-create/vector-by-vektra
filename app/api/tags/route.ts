import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { openClubSource } from "@/lib/screen-data/database";
import { recordedEventTags } from "@/lib/services/pickers";

// ---------------------------------------------------------------------------
// GET /api/tags
// The Events of the Matches this Account recorded, latest first: Home's filter.
// ---------------------------------------------------------------------------

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json({ tags: await recordedEventTags(await openClubSource(session.user.id), session.user.id) });
}
