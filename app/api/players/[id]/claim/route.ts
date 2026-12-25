import { NextResponse } from "next/server";
import { ASK_FOR_INVITE } from "@/lib/invites";

// ---------------------------------------------------------------------------
// POST /api/players/[id]/claim — removed (#70)
//
// Any Account with a verified email could claim any Unclaimed Player here. A
// Claim now needs an Invite or an Admin: an email proves someone owns an
// inbox, not that they are that Player. This answer stays for screens opened
// before the change, so they say why instead of failing.
// ---------------------------------------------------------------------------

export async function POST() {
  return NextResponse.json(
    { error: `Claiming a Player now needs an Invite. ${ASK_FOR_INVITE}` },
    { status: 410 },
  );
}
