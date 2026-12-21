import { type NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { clearDisputes, markDisputesSeen } from "@/lib/services/my-disputes";

// ---------------------------------------------------------------------------
// POST /api/disputes/mine — the Disputes card on the home screen (#52).
//
// { action: "open" }: the card was opened, so everything on it is seen and
// its "new" badge goes.
// { action: "clear", asOf }: the card was cleared as it was read at `asOf`
// (its ISO time). What changed by then is hidden; a Dispute raised or settled
// since stays on it.
// ---------------------------------------------------------------------------

const LOG = "[POST /api/disputes/mine]";

export async function POST(req: NextRequest) {
  const receivedAt = new Date();
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = session.user.id;

  const body = (await req.json().catch(() => null)) as { action?: unknown; asOf?: unknown } | null;
  try {
    if (body?.action === "open") {
      await markDisputesSeen(userId, receivedAt);
      return NextResponse.json({ ok: true });
    }
    if (body?.action === "clear" && typeof body.asOf === "string") {
      const asOf = new Date(body.asOf);
      if (Number.isNaN(asOf.getTime())) return badRequest();
      // Never past now: a Dispute raised later must still show.
      await clearDisputes(userId, asOf > receivedAt ? receivedAt : asOf);
      return NextResponse.json({ ok: true });
    }
    return badRequest();
  } catch (error) {
    console.error(`${LOG} Error:`, error);
    return NextResponse.json({ error: "failed", message: "That didn't work. Try again." }, { status: 500 });
  }
}

const badRequest = () =>
  NextResponse.json({ error: "invalid_request", message: "Send { action: \"open\" } or { action: \"clear\", asOf }." }, { status: 400 });
