import { type NextRequest, NextResponse } from "next/server";
import { getEventData } from "@/lib/services/events";
import { signedInAdminOf } from "@/lib/admin-access";
import { FOUNDERS_CLUB_ID } from "@/lib/clubs";

export async function GET(req: NextRequest) {
  if (!(await signedInAdminOf(FOUNDERS_CLUB_ID))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const tag = req.nextUrl.searchParams.get("tag");

  if (!tag || tag.trim() === "") {
    return NextResponse.json({ error: "tag is required" }, { status: 400 });
  }

  const data = await getEventData(tag.trim());
  return NextResponse.json(data);
}
