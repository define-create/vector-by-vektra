import { type NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { refusalReply } from "@/lib/replies";
import { MAX_BATCH_SIZE } from "@/lib/services/match-batch";
import { undoMatches } from "@/lib/services/undo";

// ---------------------------------------------------------------------------
// POST /api/matches/undo — a Recorder takes back Matches they saved today, all
// or none (#149). The rules are in lib/services/undo.ts.
//
//   { matchIds }  →  { matches }: each as it was saved, to fill in again
// ---------------------------------------------------------------------------

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const ids = Array.isArray(body.matchIds) ? body.matchIds.filter((id): id is string => typeof id === "string") : [];
  if (ids.length > MAX_BATCH_SIZE) {
    return NextResponse.json({ error: "too_many", message: "That’s too many Matches to undo at once." }, { status: 400 });
  }

  try {
    const undone = await undoMatches(ids, session.user.id);
    if (!undone.ok) return refusalReply(undone.refusal);
    return NextResponse.json({ matches: undone.matches });
  } catch (err) {
    console.error("[POST /api/matches/undo] Error:", err);
    // No message: the screen says it couldn't be undone and is still saved.
    return NextResponse.json({ error: "undo_failed" }, { status: 500 });
  }
}
