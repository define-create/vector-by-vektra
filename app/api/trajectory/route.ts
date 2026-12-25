import { type NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { openClubSource } from "@/lib/screen-data/database";
import { buildTrajectory, type Horizon } from "@/lib/services/trajectory";

// ---------------------------------------------------------------------------
// GET /api/trajectory?horizon=10games|7days|30days
// ---------------------------------------------------------------------------


export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rawHorizon = req.nextUrl.searchParams.get("horizon") ?? "10games";
  const horizon: Horizon =
    rawHorizon === "7days" || rawHorizon === "30days" ? rawHorizon : "10games";

  return NextResponse.json(await buildTrajectory(await openClubSource(session.user.id), session.user.id, horizon));
}
