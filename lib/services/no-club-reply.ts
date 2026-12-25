import { NextResponse } from "next/server";
import { NO_CLUB_YET } from "@/lib/clubs";

/** The answer to a change an Account in no Club can't make yet: its first Match starts its Club (#83). */
export function noClubReply() {
  return NextResponse.json({ error: "no_club", message: NO_CLUB_YET }, { status: 409 });
}
