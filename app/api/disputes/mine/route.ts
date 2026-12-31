import { type NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { markDisputesSeen } from "@/lib/services/dispute-notices";

// ---------------------------------------------------------------------------
// POST /api/disputes/mine — Home's settled-Dispute notices (#141).
//
// { action: "seen", asOf }: they were on screen, as read at `asOf` (its ISO
// time), so a Dispute settled by then isn't shown again. One settled since
// still shows.
// ---------------------------------------------------------------------------

const LOG = "[POST /api/disputes/mine]";

export async function POST(req: NextRequest) {
  const receivedAt = new Date();
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { action?: unknown; asOf?: unknown } | null;
  if (body?.action !== "seen" || typeof body.asOf !== "string") return badRequest();
  const asOf = new Date(body.asOf);
  if (Number.isNaN(asOf.getTime())) return badRequest();
  try {
    // Never past now: a Dispute settled later must still show.
    await markDisputesSeen(session.user.id, asOf > receivedAt ? receivedAt : asOf);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error(`${LOG} Error:`, error);
    return NextResponse.json({ error: "failed", message: "That didn't work. Try again." }, { status: 500 });
  }
}

const badRequest = () =>
  NextResponse.json({ error: "invalid_request", message: "Send { action: \"seen\", asOf }." }, { status: 400 });
