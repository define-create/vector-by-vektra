import { type NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { openClubSource } from "@/lib/screen-data/database";
import { buildProjection } from "@/lib/services/projection";

// ---------------------------------------------------------------------------
// GET /api/matchup?player1=&player2=&player3=&player4=
//
// Returns the full Matchup Projection payload for a doubles matchup.
// player1+player2 = primary pair ("you + partner")
// player3+player4 = opponent pair
//
// PRD: tasks/prd-matchup-screen.md §4.2
// ---------------------------------------------------------------------------

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // -------------------------------------------------------------------------
  // 3.1 — Parse and validate query params
  // -------------------------------------------------------------------------
  const { searchParams } = req.nextUrl;
  const player1Id = searchParams.get("player1");
  const player2Id = searchParams.get("player2");
  const player3Id = searchParams.get("player3");
  const player4Id = searchParams.get("player4");

  if (!player1Id || !player2Id || !player3Id || !player4Id) {
    return NextResponse.json(
      { error: "Missing required query params: player1, player2, player3, player4" },
      { status: 400 },
    );
  }

  const result = await buildProjection(await openClubSource(session.user.id), session.user.id, [player1Id, player2Id, player3Id, player4Id]);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json(result.data);
}
