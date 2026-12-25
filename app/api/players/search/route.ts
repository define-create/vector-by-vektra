import { type NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { openClubSource } from "@/lib/screen-data/database";
import { searchPlayers } from "@/lib/services/pickers";

// ---------------------------------------------------------------------------
// GET /api/players/search?q=<query>[&unclaimed=true][&includeStats=true]
// The Player picker, on Enter and Projections.
// ---------------------------------------------------------------------------

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = req.nextUrl;
  const players = await searchPlayers(await openClubSource(session.user.id), session.user.id, {
    query: searchParams.get("q")?.trim() ?? "",
    unclaimedOnly: searchParams.get("unclaimed") === "true",
    includeStats: searchParams.get("includeStats") === "true",
  });
  return NextResponse.json({ players });
}
