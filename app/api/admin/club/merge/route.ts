import { type NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { prisma } from "@/lib/db";
import { signedInAdmin } from "@/lib/admin-access";
import { closedClubReply } from "@/lib/services/closed-club";
import { emailNeededReply, hasEmail } from "@/lib/services/email-needed";
import { clubForJoinToken, DEAD_LINK_MESSAGE, tokenFromJoinLink } from "@/lib/services/join-link";
import {
  askToMerge,
  clubMergeState,
  emailAsked,
  emailMerged,
  CLUB_MERGE_REFUSALS,
  mergeClubs,
  mergesClubsDirectly,
  previewClubMerge,
} from "@/lib/services/club-merge";

// ---------------------------------------------------------------------------
// Club merge (#86): the open Club (B) merged into another (A), for B's Admins
// and the Vector Team.
//
// GET: { emailNeeded, asked, incoming, directTargets }: this Club's waiting request,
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

export const EMAIL_NEEDED = "Add your email on your Profile first: a Club merge needs one.";

/** What a Guest is told: a Club merge needs an email. */
const clubMergeEmailNeeded = () => emailNeededReply(EMAIL_NEEDED);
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
  if (!(await hasEmail(prisma, admin.userId))) return clubMergeEmailNeeded();

  const body = (await req.json().catch(() => null)) as { link?: unknown; clubId?: unknown; preview?: unknown } | null;
  let intoClubId: string;
  if (typeof body?.link === "string") {
    const found = await clubForJoinToken(prisma, tokenFromJoinLink(body.link));
    if (!found) return refused(DEAD_LINK_MESSAGE, 404);
    intoClubId = found.id;
  } else if (typeof body?.clubId === "string") {
    intoClubId = body.clubId;
  } else {
    return refused("Paste the join link of the Club to merge into.", 400);
  }

  const direct = await mergesClubsDirectly(prisma, admin.userId, admin.clubId, intoClubId);
  // A Club given by id must be one this Account merges into directly: others are reached by their link.
  if (typeof body?.link !== "string" && !direct) return refused(CLUB_MERGE_REFUSALS.not_found, 404);
  if (body?.preview === true) {
    const result = await previewClubMerge(prisma, admin.clubId, intoClubId);
    if ("refusal" in result) return refused(CLUB_MERGE_REFUSALS[result.refusal]);
    return NextResponse.json({ ...result.preview, direct });
  }

  const change = { fromClubId: admin.clubId, intoClubId, byUserId: admin.userId };
  if (!direct) {
    const asked = await prisma.$transaction((tx) => askToMerge(tx, change, new Date()));
    if (asked === "already_asked") return refused(ALREADY_ASKED);
    if (asked !== "asked") return refused(CLUB_MERGE_REFUSALS[asked]);
    await emailAsked(prisma, admin.clubId, intoClubId);
    return NextResponse.json({ outcome: "asked" });
  }

  const result = await prisma.$transaction((tx) => mergeClubs(tx, change, new Date()));
  if (result.outcome !== "merged") return refused(CLUB_MERGE_REFUSALS[result.outcome]);
  revalidateTag("command-data", "default");
  await emailMerged(result.emails);
  return NextResponse.json({ outcome: "merged", intoClubId });
}
