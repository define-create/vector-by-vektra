import { type NextRequest, NextResponse } from "next/server";
import { getEventData } from "@/lib/services/events";
import { signedInAdmin } from "@/lib/admin-access";
import { forbiddenReply } from "@/lib/replies";

export async function GET(req: NextRequest) {
  const admin = await signedInAdmin();
  if (!admin) {
    return forbiddenReply();
  }
  const tag = req.nextUrl.searchParams.get("tag");

  if (!tag || tag.trim() === "") {
    return NextResponse.json({ error: "tag is required" }, { status: 400 });
  }

  const data = await getEventData(admin.clubId, tag.trim());
  return NextResponse.json(data);
}
