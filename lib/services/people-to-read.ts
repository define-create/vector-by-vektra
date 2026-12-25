import type { PrismaClient } from "@/app/generated/prisma/client";
import type { DraftPlayer } from "@/lib/enter/draft";
import { readRoster } from "@/lib/services/roster";

const RECENT_DAYS = 30;

/**
 * The people a first name in a typed round can mean (spec #15): the Recorder,
 * the Event's Roster, then the Players they played with or recorded in the open
 * Club in the last 30 days, most recent first (#80).
 */
export async function peopleToRead(
  db: Pick<PrismaClient, "event" | "rosterEntry" | "match">,
  recorder: { userId: string; playerId: string | null; name: string },
  event: string | null,
  now: Date,
  clubId: string,
): Promise<DraftPlayer[]> {
  const { userId, playerId, name } = recorder;
  const roster = event ? await readRoster(db, event, userId, clubId) : [];
  const matches = await db.match.findMany({
    where: {
      clubId,
      voidedAt: null,
      matchDate: { gte: new Date(now.getTime() - RECENT_DAYS * 24 * 60 * 60 * 1000) },
      OR: [...(playerId ? [{ participants: { some: { playerId } } }] : []), { enteredByUserId: userId }],
    },
    select: { participants: { select: { player: { select: { id: true, displayName: true, deletedAt: true } } } } },
    orderBy: [{ matchDate: "desc" }, { createdAt: "desc" }],
  });
  const recent = matches.flatMap((m) => m.participants.map((p) => p.player)).filter((p) => !p.deletedAt);

  const others = new Map([...roster, ...recent].map((p) => [p.id, p.displayName]));
  if (playerId) others.delete(playerId);
  return [
    { kind: "me", name },
    ...[...others].map(([id, displayName]): DraftPlayer => ({ kind: "player", id, name: displayName })),
  ];
}
