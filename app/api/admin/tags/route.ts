import { type NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { signedInAdmin } from "@/lib/admin-access";
import { prisma } from "@/lib/db";
import { writeAuditEvent } from "@/lib/services/audit";
import { renameEvent, TagTaken, tagTakenReply } from "@/lib/services/event-record";
import { normaliseName } from "@/lib/name-key";
import { closedClubReply } from "@/lib/services/closed-club-reply";

// ---------------------------------------------------------------------------
// GET /api/admin/tags
// Returns all distinct tags with their match counts.
// ---------------------------------------------------------------------------

export async function GET() {
  const admin = await signedInAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const rows = await prisma.match.groupBy({
    by: ["tag"],
    where: { clubId: admin.clubId, tag: { not: null }, voidedAt: null },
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
  const admin = await signedInAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (admin.closed) return closedClubReply();
  const adminId = admin.userId;

  const body = await req.json().catch(() => ({})) as { from?: unknown; to?: unknown };
  const fromTag = typeof body.from === "string" ? body.from.trim() : "";
  const toTag = typeof body.to === "string" ? normaliseName(body.to) : "";

  if (!fromTag || !toTag) {
    return NextResponse.json({ error: "Both 'from' and 'to' tags are required" }, { status: 400 });
  }
  if (fromTag === toTag) {
    return NextResponse.json({ error: "'from' and 'to' must be different" }, { status: 400 });
  }

  let renamed: Awaited<ReturnType<typeof renameEvent>>;
  try {
    renamed = await prisma.$transaction((tx) => renameEvent(tx, fromTag, toTag, admin.clubId));
  } catch (err) {
    if (err instanceof TagTaken) return tagTakenReply(err);
    throw err;
  }
  const { name, matchesUpdated, merged } = renamed;

  await writeAuditEvent(
    {
      entityType: "Match",
      entityId: "bulk",
      actionType: "rename_tag",
      adminUserId: adminId,
      clubId: admin.clubId,
      metadata: { from: fromTag, to: name, matchesUpdated, merged },
    },
    prisma,
  );

  // Event pages and home screens are cached by Tag.
  revalidateTag("event", "default");
  revalidateTag("command-data", "default");

  return NextResponse.json({ ok: true, name, matchesUpdated, merged });
}
