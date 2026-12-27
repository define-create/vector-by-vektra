import { type NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import type { DraftPlayer } from "@/lib/enter/draft";
import type { ReadMatch, Recorder } from "@/lib/enter/review";
import { nameKey, normaliseName } from "@/lib/name-key";
import { isMe, readRound, whoIs, type OutsidePlayer, type TypedMatch } from "@/lib/reading/read-round";
import { MAX_BATCH_SIZE } from "@/lib/services/match-batch";
import { peopleToRead } from "@/lib/services/people-to-read";
import { mayRecordForOthers, openClubIdOf } from "@/lib/services/open-club";
import { currentMemberOf } from "@/lib/clubs";

// ---------------------------------------------------------------------------
// POST /api/matches/read — reads typed results into draft Matches for the
// review (#41). It saves nothing, and nothing leaves Vector: the text is read
// by fixed rules (lib/reading/read-round.ts).
//
//   { text, event }  →  { matches, recorder }
// ---------------------------------------------------------------------------

const LOG = "[POST /api/matches/read]";
const MAX_TEXT = 5000;

const refuse = (status: number, error: string, message: string) => NextResponse.json({ error, message }, { status });

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = session.user.id;

  const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const text = typeof body.text === "string" ? body.text : "";
  const event = typeof body.event === "string" ? normaliseName(body.event) || null : null;
  if (!text.trim()) return refuse(400, "invalid_request", "Type at least one Match.");
  if (text.length > MAX_TEXT) return refuse(400, "too_long", "That’s too long to read at once. Send it in two parts.");

  const round = readRound(text);
  if (!round.ok) return refuse(422, "unreadable", round.error);
  if (round.matches.length > MAX_BATCH_SIZE) {
    return refuse(422, "too_many", `That’s more than ${MAX_BATCH_SIZE} Matches. Send them in two parts.`);
  }

  try {
    const account = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        displayName: true,
        player: { select: { id: true, displayName: true, deletedAt: true } },
      },
    });
    if (!account) return NextResponse.json({ error: "User not found" }, { status: 404 });
    const mine = account.player && !account.player.deletedAt ? account.player : null;
    const clubId = await openClubIdOf(prisma, userId);
    const recorder: Recorder = {
      playerId: mine?.id ?? null,
      name: mine?.displayName ?? account.displayName,
      canRecordForOthers: await mayRecordForOthers(prisma, userId, clubId),
    };

    // Names are read within the open Club (#80).
    const people = await peopleToRead(prisma, { userId, ...recorder }, event, new Date(), clubId);
    return NextResponse.json({ matches: await withPlayers(round.matches, people, recorder.playerId, clubId), recorder });
  } catch (err) {
    console.error(`${LOG} Error:`, err);
    return refuse(500, "failed", "Something went wrong. Please try again.");
  }
}

/**
 * Puts the Players to the names. Someone else in the Club with exactly that
 * name is offered with their latest Match, but not chosen: they may be
 * someone else.
 */
async function withPlayers(
  matches: TypedMatch[],
  people: DraftPlayer[],
  myId: string | null,
  clubId: string,
): Promise<ReadMatch[]> {
  const listed = new Set(people.map((p) => nameKey(p.name)));
  const others = [...new Set(matches.flatMap((m) => m.names))].filter(
    (name) => !isMe(name) && !listed.has(nameKey(name)),
  );
  const found =
    others.length === 0
      ? []
      : await prisma.player.findMany({
          where: {
            deletedAt: null,
            ...currentMemberOf(clubId),
            OR: others.map((name) => ({ displayName: { equals: name, mode: "insensitive" as const } })),
          },
          select: {
            id: true,
            displayName: true,
            matchParticipants: {
              where: { match: { clubId, voidedAt: null } },
              orderBy: { match: { matchDate: "desc" } },
              take: 1,
              select: { match: { select: { matchDate: true, tag: true } } },
            },
          },
          orderBy: { createdAt: "asc" },
        });
  const named = (written: string): OutsidePlayer[] =>
    found
      .filter((p) => p.id !== myId && nameKey(p.displayName) === nameKey(written))
      .map((p) => {
        const last = p.matchParticipants[0]?.match;
        return {
          id: p.id,
          player: { kind: "player", id: p.id, name: p.displayName },
          lastPlayed: last ? { at: last.matchDate.toISOString(), event: last.tag } : null,
        };
      });
  return matches.map((m) => ({
    names: m.names.map((written) => whoIs(written, people, named(written))) as ReadMatch["names"],
    scores: m.scores,
  }));
}
