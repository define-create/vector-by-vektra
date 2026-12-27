import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { checkBatch, readBatchRequest, refuseLeftPlayers } from "@/lib/services/batch-check";
import { findEventName } from "@/lib/services/event-record";
import { refusalReply } from "@/lib/replies";

// ---------------------------------------------------------------------------
// POST /api/matches/check — which of these Matches look already recorded, for
// the review's cards (spec #15, "Duplicate check"). It saves nothing.
//
// It takes the same request as POST /api/matches and answers
// { duplicates: [{ index, existing?, sameAsIndex? }] }. Saving checks again, so
// the review doesn't have to wait for this.
// ---------------------------------------------------------------------------

export async function POST(req: NextRequest) {
  const receivedAt = new Date();
  try {
    const request = await readBatchRequest(req);
    if (request.refusal) return refusalReply(request.refusal);
    const { userId, account, club, trusted, batch } = request;

    const event = batch.event ? await findEventName(prisma, batch.event, club.id) : null;
    const recorder = { userId, playerId: account.player?.id ?? null, trusted };
    // Duplicates by the open Club's day (#78).
    const checked = await checkBatch(prisma, batch.matches, event, recorder, receivedAt, club);
    if (checked.refusal) return refusalReply(checked.refusal);
    const left = await refuseLeftPlayers(prisma, club.id, checked.knownPlayers);
    return left ? refusalReply(left.refusal) : NextResponse.json({ duplicates: checked.duplicates });
  } catch (error) {
    console.error("[POST /api/matches/check] Error:", error);
    return NextResponse.json({ error: "Failed to check the Matches" }, { status: 500 });
  }
}
