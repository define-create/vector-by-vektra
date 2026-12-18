import Anthropic from "@anthropic-ai/sdk";
import { type NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import type { ReadMatch, Recorder } from "@/lib/enter/review";
import { nameKey, normaliseName } from "@/lib/name-key";
import { readingLimiter } from "@/lib/rate-limit";
import { MAX_GUESSES } from "@/lib/reading/check-reply";
import { readText, type Unreadable } from "@/lib/reading/read-text";
import { overLimit } from "@/lib/services/limit-reply";
import { MAX_BATCH_SIZE } from "@/lib/services/match-batch";
import { peopleToRead } from "@/lib/services/people-to-read";
import { canRecordForOthers } from "@/lib/services/scorekeepers";

// ---------------------------------------------------------------------------
// POST /api/matches/read — reads typed or dictated results into draft Matches
// (spec #15, "Reading text and photos"). It saves nothing.
//
//   { text, event }  →  { matches, recorder }
//
// The AI service gets the text and the names from
// lib/services/people-to-read.ts, nothing else. Neither is ever logged.
// ---------------------------------------------------------------------------

/** Reading a long round can take longer than other requests. */
export const maxDuration = 60;

const LOG = "[POST /api/matches/read]";
const MAX_TEXT = 5000;

const refuse = (status: number, error: string, message: string) => NextResponse.json({ error, message }, { status });

const UNREADABLE: Record<Unreadable, string> = {
  no_matches: "No Matches found in this text. Each one needs four names and a score.",
  unreadable: "This text couldn’t be read. Change it and try again, or go back and tap the Match in.",
};

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = session.user.id;

  const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const text = typeof body.text === "string" ? body.text.trim() : "";
  const event = typeof body.event === "string" ? normaliseName(body.event) || null : null;
  if (!text) return refuse(400, "invalid_request", "Type at least one Match.");
  if (text.length > MAX_TEXT) return refuse(400, "too_long", "That’s too long to read at once. Send it in two parts.");

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    console.error(`${LOG} ANTHROPIC_API_KEY isn't set`);
    return refuse(503, "unavailable", "Reading text isn’t set up here yet. Go back and tap the Match in.");
  }

  const limited = await overLimit(readingLimiter, userId, "You’ve sent a lot of text this hour.");
  if (limited) return limited;

  try {
    const account = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        displayName: true,
        scorekeeperSince: true,
        player: { select: { id: true, displayName: true, deletedAt: true } },
      },
    });
    if (!account) return NextResponse.json({ error: "User not found" }, { status: 404 });
    const mine = account.player && !account.player.deletedAt ? account.player : null;
    const recorder: Recorder = {
      playerId: mine?.id ?? null,
      name: mine?.displayName ?? account.displayName,
      canRecordForOthers: canRecordForOthers(session.user.role, account),
    };

    const people = await peopleToRead(prisma, { userId, ...recorder }, event, new Date());
    const client = new Anthropic({ apiKey, timeout: 25_000, maxRetries: 1 });
    const result = await readText(client, text, people);
    if (!result.ok) return refuse(422, result.reason, UNREADABLE[result.reason]);
    if (result.matches.length > MAX_BATCH_SIZE) {
      return refuse(422, "too_many", `That’s more than ${MAX_BATCH_SIZE} Matches. Send them in two parts.`);
    }
    return NextResponse.json({ matches: await offerClubPlayers(result.matches), recorder });
  } catch (err) {
    if (err instanceof Anthropic.APIError) {
      // Never its message, which can quote the request.
      console.error(`${LOG} The AI service failed: status ${err.status ?? "none"}, request ${err.requestID ?? "none"}`);
      return refuse(503, "unavailable", "Reading text isn’t working right now. Try again, or go back and tap the Match in.");
    }
    console.error(`${LOG} Error:`, err);
    return refuse(500, "failed", "Something went wrong. Please try again.");
  }
}

/**
 * A name that fits nobody who was sent may still be a Player in the Club, just
 * not a recent one. They're offered first, for the Recorder to confirm, so the
 * review never calls them new.
 */
async function offerClubPlayers(matches: ReadMatch[]): Promise<ReadMatch[]> {
  const isOpen = (n: ReadMatch["names"][number]) => !n.player && !n.unsure && n.written !== "";
  const written = [...new Set(matches.flatMap((m) => m.names.filter(isOpen)).map((n) => n.written))];
  if (written.length === 0) return matches;

  const found = await prisma.player.findMany({
    where: {
      deletedAt: null,
      OR: written.map((name) => ({ displayName: { equals: name, mode: "insensitive" as const } })),
    },
    select: { id: true, displayName: true },
    orderBy: { createdAt: "asc" },
  });
  return matches.map((m) => ({
    ...m,
    names: m.names.map((n) => {
      if (!isOpen(n)) return n;
      const same = found
        .filter((p) => nameKey(p.displayName) === nameKey(n.written))
        .map((p) => ({ kind: "player" as const, id: p.id, name: p.displayName }));
      return same.length === 0 ? n : { ...n, unsure: true, guesses: [...same, ...n.guesses].slice(0, MAX_GUESSES) };
    }) as ReadMatch["names"],
  }));
}
