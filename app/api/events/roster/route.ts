import { type NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { nameKey, normaliseName } from "@/lib/name-key";
import { countMatchesToday } from "@/lib/services/event-choice";
import { ensureEvent, findEventName } from "@/lib/services/event-record";
import { findOrCreateShadowPlayer } from "@/lib/services/players";
import { addToRoster, readRoster, rosterPlayerIds } from "@/lib/services/roster";

// ---------------------------------------------------------------------------
// An Event's Roster (#38). Any Account can see and change it. Every method
// answers with the Roster as it now is: { players }.
//
//   GET    ?event=   also answers yourMatchesToday: how many Matches you recorded
//                    under it this Club Day, which switching Events offers to move
//   POST   { event, playerIds?, newNames?: [{ name, confirmed }], copyFrom? }
//   DELETE ?event=&playerId=
// ---------------------------------------------------------------------------

const MAX_ADDED = 100;

async function signedInUserId(): Promise<string | null> {
  return (await getServerSession(authOptions))?.user?.id ?? null;
}

const unauthorized = () => NextResponse.json({ error: "Unauthorized" }, { status: 401 });
const refuse = (status: number, error: string) => NextResponse.json({ error }, { status });

const rosterReply = async (event: string, userId: string) =>
  NextResponse.json({ players: await readRoster(prisma, event, userId) });

export async function GET(req: NextRequest) {
  const userId = await signedInUserId();
  if (!userId) return unauthorized();

  const event = req.nextUrl.searchParams.get("event") ?? "";
  if (!nameKey(event)) return refuse(400, "event is required");
  const [players, yourMatchesToday] = await Promise.all([
    readRoster(prisma, event, userId),
    findEventName(prisma, event).then((name) => countMatchesToday(prisma, name, new Date(), userId)),
  ]);
  return NextResponse.json({ players, yourMatchesToday });
}

export async function POST(req: NextRequest) {
  const userId = await signedInUserId();
  if (!userId) return unauthorized();

  const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const typedEvent = typeof body.event === "string" ? normaliseName(body.event) : "";
  const copyFrom = typeof body.copyFrom === "string" ? normaliseName(body.copyFrom) : "";
  const playerIds = Array.isArray(body.playerIds) ? [...new Set(body.playerIds)] : [];
  const newNames = (Array.isArray(body.newNames) ? body.newNames : []) as ({ name?: unknown; confirmed?: unknown } | null)[];

  if (!typedEvent) return refuse(400, "event is required");
  if (!playerIds.every((id): id is string => typeof id === "string")) return refuse(400, "playerIds must be ids");
  if (!copyFrom && playerIds.length + newNames.length === 0) return refuse(400, "Nobody to add");
  if (playerIds.length + newNames.length > MAX_ADDED) return refuse(400, `Add up to ${MAX_ADDED} Players at a time`);

  const names: string[] = [];
  for (const entry of newNames) {
    const name = typeof entry?.name === "string" ? normaliseName(entry.name) : "";
    if (!name) return refuse(400, "A new Player needs a name");
    if (entry?.confirmed !== true) return refuse(422, `“${name}” isn't confirmed as a new Player`);
    names.push(name);
  }

  if (playerIds.length > 0) {
    const known = await prisma.player.count({ where: { id: { in: playerIds }, deletedAt: null } });
    if (known !== playerIds.length) return refuse(422, "One of these Players doesn't exist any more");
  }

  const event = await prisma.$transaction(async (tx) => {
    const name = await ensureEvent(tx, typedEvent, userId);
    const ids = [...playerIds];
    // One at a time: the same new name twice is one Player.
    for (const newName of names) ids.push((await findOrCreateShadowPlayer(newName, tx)).id);
    if (copyFrom) ids.push(...(await rosterPlayerIds(tx, copyFrom)));
    await addToRoster(tx, name, ids, userId, "added");
    return name;
  });
  return rosterReply(event, userId);
}

export async function DELETE(req: NextRequest) {
  const userId = await signedInUserId();
  if (!userId) return unauthorized();

  const event = req.nextUrl.searchParams.get("event") ?? "";
  const playerId = req.nextUrl.searchParams.get("playerId") ?? "";
  if (!nameKey(event) || !playerId) return refuse(400, "event and playerId are required");

  // Already removed by another Recorder: the same result.
  await prisma.rosterEntry.deleteMany({ where: { playerId, event: { nameKey: nameKey(event) } } });
  return rosterReply(event, userId);
}
