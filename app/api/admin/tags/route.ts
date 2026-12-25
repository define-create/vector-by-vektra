import { type NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { FOUNDERS_CLUB_ID } from "@/lib/clubs";
import { isAdminOf } from "@/lib/services/club-roles";
import { prisma } from "@/lib/db";
import { writeAuditEvent } from "@/lib/services/audit";
import { renameEvent } from "@/lib/services/event-record";
import { normaliseName } from "@/lib/name-key";

// ---------------------------------------------------------------------------
// GET /api/admin/tags
// Returns all distinct tags with their match counts.
// ---------------------------------------------------------------------------

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !(await isAdminOf(prisma, session.user.id, FOUNDERS_CLUB_ID))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const rows = await prisma.match.groupBy({
    by: ["tag"],
    where: { tag: { not: null }, voidedAt: null },
    _count: { id: true },
    orderBy: { tag: "asc" },
  });

  const tags = rows
    .filter((r) => r.tag !== null)
    .map((r) => ({ tag: r.tag as string, count: r._count.id }));

  return NextResponse.json({ tags });
}

// ---------------------------------------------------------------------------
// POST /api/admin/tags
// Body: { from: string; to: string }
// Renames the Event and the Tag on its Matches. If `to` is another existing
// Event, ignoring case and spaces, the two are merged under its name.
// ---------------------------------------------------------------------------

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !(await isAdminOf(prisma, session.user.id, FOUNDERS_CLUB_ID))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({})) as { from?: unknown; to?: unknown };
  const fromTag = typeof body.from === "string" ? body.from.trim() : "";
  const toTag = typeof body.to === "string" ? normaliseName(body.to) : "";

  if (!fromTag || !toTag) {
    return NextResponse.json({ error: "Both 'from' and 'to' tags are required" }, { status: 400 });
  }
  if (fromTag === toTag) {
    return NextResponse.json({ error: "'from' and 'to' must be different" }, { status: 400 });
  }

  const { name, matchesUpdated, merged } = await prisma.$transaction((tx) => renameEvent(tx, fromTag, toTag));

  await writeAuditEvent(
    {
      entityType: "Match",
      entityId: "bulk",
      actionType: "rename_tag",
      adminUserId: session.user.id,
      metadata: { from: fromTag, to: name, matchesUpdated, merged },
    },
    prisma,
  );

  // Event pages and home screens are cached by Tag.
  revalidateTag("event", "default");
  revalidateTag("command-data", "default");

  return NextResponse.json({ ok: true, name, matchesUpdated, merged });
}
