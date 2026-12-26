import { type NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { prisma } from "@/lib/db";
import { signedInAdmin } from "@/lib/admin-access";
import { closedClubReply } from "@/lib/services/closed-club";
import { hasEmail } from "@/lib/services/club-merge";
import { giveHonour, honoursIn, HONOUR_DESCRIPTION_MAX, HONOUR_NAME_MAX } from "@/lib/services/honours";

// ---------------------------------------------------------------------------
// Honours in the open Club (#90).
//
// GET: { members, honours }: its Members, to choose from, and the Honours
// given there and not taken back, newest first.
// POST { playerId, name, description? }: gives a Member an Honour, shown next
// to their name in this Club. 400 for an Achievement, or a name or description
// that's empty or too long; 404 for a Player who isn't a Member now.
// A Guest Admin is asked to add an email first. To take one back, ./[id].
// ---------------------------------------------------------------------------

export const HONOURS_EMAIL_NEEDED = "Add your email on your Profile first: giving Honours needs one.";

/** What a Guest Admin is told: Honours need an email. */
export const honoursEmailNeededReply = () =>
  NextResponse.json({ error: "email_needed", message: HONOURS_EMAIL_NEEDED }, { status: 403 });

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
  return NextResponse.json({ members, honours: await honoursIn(prisma, admin.clubId) });
}

export async function POST(req: NextRequest) {
  const admin = await signedInAdmin();
  if (!admin) return forbidden();
  if (admin.closed) return closedClubReply();
  if (!(await hasEmail(prisma, admin.userId))) return honoursEmailNeededReply();

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (body?.kind !== undefined && body.kind !== "honour") return invalid("Admins can give Honours only: Achievements are earned by play.");
  if (typeof body?.playerId !== "string") return invalid("playerId is required.");
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) return invalid("Give the Honour a name.");
  if (name.length > HONOUR_NAME_MAX) return invalid(`An Honour's name is at most ${HONOUR_NAME_MAX} characters.`);
  const description = typeof body.description === "string" && body.description.trim() ? body.description.trim() : null;
  if (description && description.length > HONOUR_DESCRIPTION_MAX) {
    return invalid(`A description is at most ${HONOUR_DESCRIPTION_MAX} characters.`);
  }

  const result = await prisma.$transaction((tx) =>
    giveHonour(tx, { clubId: admin.clubId, playerId: body.playerId as string, name, description, byUserId: admin.userId }, new Date()),
  );
  if (result === "not_member") return NextResponse.json({ error: "That Player isn't a Member of this Club." }, { status: 404 });
  revalidateTag("event", "default");
  revalidateTag("command-data", "default");
  return NextResponse.json({ ok: true }, { status: 201 });
}
