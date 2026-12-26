import { type NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { prisma } from "@/lib/db";
import { signedInAdmin } from "@/lib/admin-access";
import { closedClubReply } from "@/lib/services/closed-club";
import { emailNeededReply, hasEmail } from "@/lib/services/email-needed";
import { giveHonour, honoursIn, honoursList, HONOUR_NOTE_MAX } from "@/lib/services/honours";

// ---------------------------------------------------------------------------
// Honours in the open Club (#90).
//
// GET: { members, list, honours }: its Members and Vector's list of Honours,
// to choose from, and the Honours given there and not taken back, newest first.
// POST { playerId, badgeId, note? }: gives a Member an Honour from the list,
// shown next to their name in this Club. A one-holder Honour moves to them.
// 400 for a Badge not on the list (an Achievement too) or a note that's too
// long; 404 for a Player who isn't a Member now; 409 for an Honour they hold.
// A Guest Admin is asked to add an email first. To take one back, ./[id].
// ---------------------------------------------------------------------------

export const HONOURS_EMAIL_NEEDED = "Add your email on your Profile first: giving Honours needs one.";

/** The Leaderboards and Home show Badges: they're read again after a change. */
export function revalidateBadges() {
  revalidateTag("event", "default");
  revalidateTag("command-data", "default");
}

const forbidden = () => NextResponse.json({ error: "Forbidden" }, { status: 403 });
const invalid = (error: string) => NextResponse.json({ error }, { status: 400 });

export async function GET() {
  const admin = await signedInAdmin();
  if (!admin) return forbidden();
  const memberships = await prisma.clubMember.findMany({
    where: { clubId: admin.clubId, leftAt: null, player: { deletedAt: null } },
    include: { player: true },
  });
  const members = memberships
    .map((m) => ({ id: m.player.id, displayName: m.player.displayName }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
  const [list, honours] = await Promise.all([honoursList(prisma), honoursIn(prisma, admin.clubId)]);
  return NextResponse.json({ members, list, honours });
}

export async function POST(req: NextRequest) {
  const admin = await signedInAdmin();
  if (!admin) return forbidden();
  if (admin.closed) return closedClubReply();
  if (!(await hasEmail(prisma, admin.userId))) return emailNeededReply(HONOURS_EMAIL_NEEDED);

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (typeof body?.playerId !== "string") return invalid("playerId is required.");
  if (typeof body.badgeId !== "string") return invalid("Choose an Honour from the list.");
  const note = typeof body.note === "string" && body.note.trim() ? body.note.trim() : null;
  if (note && note.length > HONOUR_NOTE_MAX) return invalid(`A note is at most ${HONOUR_NOTE_MAX} characters.`);

  const gift = { clubId: admin.clubId, playerId: body.playerId, badgeId: body.badgeId, note, byUserId: admin.userId };
  const result = await prisma.$transaction((tx) => giveHonour(tx, gift, new Date()));
  if (result === "not_on_list") return invalid("Choose an Honour from the list: Achievements are earned by play.");
  if (result === "not_member") return NextResponse.json({ error: "That Player isn't a Member of this Club." }, { status: 404 });
  if (result === "already_held") return NextResponse.json({ error: "They already hold that Honour." }, { status: 409 });
  revalidateBadges();
  return NextResponse.json({ ok: true }, { status: 201 });
}
