import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { signedInAdmin } from "@/lib/admin-access";
import { forbiddenReply } from "@/lib/replies";

// ---------------------------------------------------------------------------
// GET /api/admin/audit-events?page=
// Admin: read-only paginated audit log.
// NEVER expose update or delete endpoints for this table.
// ---------------------------------------------------------------------------

const PAGE_SIZE = 30;

export async function GET(req: NextRequest) {
  const admin = await signedInAdmin();
  if (!admin) {
    return forbiddenReply();
  }
  const page = Math.max(
    1,
    parseInt(req.nextUrl.searchParams.get("page") ?? "1", 10),
  );

  // The open Club's entries; the Vector Team also sees those about no one Club (#79).
  const where = admin.vectorTeam ? { OR: [{ clubId: admin.clubId }, { clubId: null }] } : { clubId: admin.clubId };

  const [events, total] = await Promise.all([
    prisma.auditEvent.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        admin: { select: { id: true, handle: true } },
      },
    }),
    prisma.auditEvent.count({ where }),
  ]);

  return NextResponse.json({
    events,
    pagination: { page, pageSize: PAGE_SIZE, total },
  });
}
