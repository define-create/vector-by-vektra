import { type NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { prisma } from "@/lib/db";
import { signedInAdmin } from "@/lib/admin-access";
import { closedClubReply } from "@/lib/services/closed-club";
import { clubForJoinToken, DEAD_LINK_MESSAGE, tokenFromJoinLink } from "@/lib/services/join-link";
import {
  askToMerge,
  clubMergeState,
  emailAsked,
  emailMerged,
  hasEmail,
  MERGE_REFUSALS,
  mergeClubs,
  mergesDirectly,
  previewMerge,
} from "@/lib/services/club-merge";

// ---------------------------------------------------------------------------
// Club merge (#86): the open Club (B) merged into another (A), for B's Admins
// and the Vector Team.
//
// GET: { emailNeeded, asked, incoming, adminOf }: this Club's waiting request,
// those waiting for its answer, and other Clubs this Account is an Admin of.
//
// POST { link } or { clubId }, with preview: true for the confirmation first:
//   - { link }: A's join link, as pasted.
//   - { clubId }: another Club this Account is an Admin of.
// A preview answers { from, into, moves, direct }. Without preview, an Admin
// of both Clubs, or the Vector Team, merges at once ({ outcome: "merged" });
// anyone else asks A's Admins ({ outcome: "asked" }), who are emailed. Guests can't: a Club
// merge needs an email. Neither Club may be closed.
// ---------------------------------------------------------------------------

export const EMAIL_NEEDED = "Add your email on your Profile first: merging Clubs needs one.";
export const ALREADY_ASKED = "This Club is already waiting for an answer. Withdraw that request first.";

const forbidden = () => NextResponse.json({ error: "Forbidden" }, { status: 403 });
const refused = (message: string, status = 409) => NextResponse.json({ error: message }, { status });

export async function GET() {
  const admin = await signedInAdmin();
  if (!admin) return forbidden();
  return NextResponse.json(await clubMergeState(prisma, admin.clubId, admin.userId));
}

export async function POST(req: NextRequest) {
  const admin = await signedInAdmin();
  if (!admin) return forbidden();
  if (admin.closed) return closedClubReply();
  if (!(await hasEmail(prisma, admin.userId))) return NextResponse.json({ error: "email_needed", message: EMAIL_NEEDED }, { status: 403 });

  const body = (await req.json().catch(() => null)) as { link?: unknown; clubId?: unknown; preview?: unknown } | null;
  let intoClubId: string | null = null;
  if (typeof body?.link === "string") {
    intoClubId = (await clubForJoinToken(prisma, tokenFromJoinLink(body.link)))?.id ?? null;
    if (!intoClubId) return refused(DEAD_LINK_MESSAGE, 404);
  } else if (typeof body?.clubId === "string") {
    // Only a Club this Account merges into directly: others are reached by their link.
    if (await mergesDirectly(prisma, admin.userId, admin.clubId, body.clubId)) intoClubId = body.clubId;
    if (!intoClubId) return refused(MERGE_REFUSALS.not_found, 404);
  } else {
    return refused("Paste the join link of the Club to merge into.", 400);
  }

  const direct = await mergesDirectly(prisma, admin.userId, admin.clubId, intoClubId);
  if (body?.preview === true) {
    const result = await previewMerge(prisma, admin.clubId, intoClubId);
    if ("refusal" in result) return refused(MERGE_REFUSALS[result.refusal]);
    return NextResponse.json({ ...result.preview, direct });
  }

  const change = { fromClubId: admin.clubId, intoClubId, byUserId: admin.userId };
  if (!direct) {
    const asked = await prisma.$transaction((tx) => askToMerge(tx, change, new Date()));
    if (asked === "already_asked") return refused(ALREADY_ASKED);
    if (asked !== "asked") return refused(MERGE_REFUSALS[asked]);
    await emailAsked(prisma, admin.clubId, intoClubId);
    return NextResponse.json({ outcome: "asked" });
  }

  const result = await prisma.$transaction((tx) => mergeClubs(tx, change, new Date()));
  if (result.outcome !== "merged") return refused(MERGE_REFUSALS[result.outcome]);
  revalidateTag("command-data", "default");
  await emailMerged(result.emails);
  return NextResponse.json({ outcome: "merged", intoClubId });
}
