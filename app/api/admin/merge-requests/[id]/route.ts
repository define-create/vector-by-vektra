import { type NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { FOUNDERS_CLUB_ID } from "@/lib/clubs";
import { isAdminOf } from "@/lib/services/club-roles";
import { decideMergeRequest } from "@/lib/services/merge-requests";

// ---------------------------------------------------------------------------
// POST /api/admin/merge-requests/[id] { decision: "approve" | "decline" } —
// decides a merge review request, once (#64).
//
//   approve   merges through the Merge service; a refused merge (two Players
//             in the same Match, say) answers 409 and the request stays waiting
//   decline   an Invite-claimed Player goes back to Unclaimed
//
// Answers { ok, message }, 409 when already decided, 404 when not found.
// ---------------------------------------------------------------------------

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  // The real check: proxy.ts only reads the session's hint (#77).
  if (!session?.user?.id || !(await isAdminOf(prisma, session.user.id, FOUNDERS_CLUB_ID))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await req.json().catch(() => null)) as { decision?: unknown } | null;
  const decision = body?.decision;
  if (decision !== "approve" && decision !== "decline") {
    return NextResponse.json({ error: 'decision must be "approve" or "decline"' }, { status: 400 });
  }

  const { id } = await params;
  let result: Awaited<ReturnType<typeof decideMergeRequest>>;
  try {
    result = await decideMergeRequest(id, decision, session.user.id);
  } catch (err) {
    console.error("[POST /api/admin/merge-requests/[id]] Error:", err);
    return NextResponse.json({ error: "The request wasn't decided. Please try again." }, { status: 500 });
  }
  if (!result.ok) {
    const status = { not_found: 404, already_decided: 409, merge_refused: 409 }[result.reason];
    return NextResponse.json({ error: result.message }, { status });
  }

  // Players changed hands: Home and the cached screens catch up.
  revalidateTag("command", "default");
  revalidateTag("command-data", "default");
  return NextResponse.json({ ok: true, message: result.message });
}
