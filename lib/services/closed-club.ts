// A closed Club is read-only (#85): whether one is, and what a route that
// would change something in it answers.

import { NextResponse } from "next/server";
import type { PrismaClient } from "@/app/generated/prisma/client";

/** What a closed Club says when something would change in it (#85). */
export const CLOSED_CLUB_MESSAGE = "This Club is closed: its history stays, but nothing new can be recorded or changed.";

/** The answer to a change in a closed Club, which is read-only (#85). */
export function closedClubReply() {
  return NextResponse.json({ error: "club_closed", message: CLOSED_CLUB_MESSAGE }, { status: 409 });
}

/** Whether the Club is closed. */
export async function isClubClosed(db: Pick<PrismaClient, "club">, clubId: string): Promise<boolean> {
  const club = await db.club.findUnique({ where: { id: clubId }, select: { closedAt: true } });
  return club?.closedAt != null;
}
