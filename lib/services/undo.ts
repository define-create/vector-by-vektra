/**
 * Undo (#149): a Recorder takes back Matches they saved today. Each becomes Void, as an Admin's
 * Void makes it: it stays in history but no longer counts, an open Dispute on it is settled, and
 * Ratings, Leaderboards and the Event's results are worked out again. It follows the terms of
 * editing a Match: the Recorder's own, until midnight (club time) on the day it was recorded, not
 * in a closed Club, not already Void. Several at once (a Round on Courts) are all made Void, or none.
 */

import { revalidateTag } from "next/cache";
import { prisma } from "@/lib/db";
import { isCorrectionWindowOpen } from "@/lib/correction-window";
import type { SavedPlayer } from "@/lib/enter/draft";
import { refusal, type Refusal } from "@/lib/refusal";
import { writeAuditEvent } from "@/lib/services/audit";
import { CLOSED_CLUB_REFUSAL, isClubClosed } from "@/lib/services/closed-club";
import { runRecompute } from "@/lib/services/recompute";
import { settleWithMatch } from "@/lib/services/settle-dispute";

/** An undone Match as it was saved, to put back on the entry screen. */
export interface UndoneMatch {
  id: string;
  team1: SavedPlayer[];
  team2: SavedPlayer[];
  /** Null for a Match of several games, which the entry screen can't hold. */
  score: { team1: number; team2: number } | null;
}

export type Undone = { ok: true; matches: UndoneMatch[] } | { ok: false; refusal: Refusal };

const REFUSALS = {
  no_matches: { status: 400, message: "No Match to undo." },
  not_found: { status: 404, message: "Match not found." },
  not_yours: { status: 403, message: "Only the Match's Recorder can undo it." },
  too_late: { status: 403, message: "A Match can be undone until midnight on the day it was recorded." },
  already_void: { status: 409, message: "This Match is already Void." },
} as const;

type UndoRefusal = keyof typeof REFUSALS;

const refuse = (error: UndoRefusal): Undone => ({
  ok: false,
  refusal: refusal(REFUSALS[error].status, { error, message: REFUSALS[error].message }),
});

/** Thrown inside the transaction, so none of the Matches is made Void. */
class Refused extends Error {
  constructor(readonly reason: UndoRefusal) {
    super(reason);
  }
}

export async function undoMatches(matchIds: string[], recorderUserId: string, now: Date = new Date()): Promise<Undone> {
  const ids = [...new Set(matchIds)];
  if (ids.length === 0) return refuse("no_matches");

  const found = await prisma.match.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      clubId: true,
      enteredByUserId: true,
      createdAt: true,
      matchDate: true,
      voidedAt: true,
      tag: true,
      participants: { select: { playerId: true, team: true, player: { select: { displayName: true, userId: true } } }, orderBy: { id: "asc" } },
      games: { select: { gameOrder: true, team1Score: true, team2Score: true } },
    },
  });
  const matches = ids.map((id) => found.find((m) => m.id === id));
  if (matches.some((m) => !m)) return refuse("not_found");
  const rows = matches as (typeof found)[number][];

  if (rows.some((m) => m.enteredByUserId !== recorderUserId)) return refuse("not_yours");
  if (rows.some((m) => !isCorrectionWindowOpen(m.createdAt, now))) return refuse("too_late");
  if (rows.some((m) => m.voidedAt)) return refuse("already_void");
  for (const clubId of new Set(rows.map((m) => m.clubId))) {
    if (await isClubClosed(prisma, clubId)) return { ok: false, refusal: CLOSED_CLUB_REFUSAL };
  }

  try {
    await prisma.$transaction(async (tx) => {
      for (const m of rows) {
        await settleWithMatch(tx, m.id, recorderUserId, null, m.clubId);
        // Only while it still counts: made Void meanwhile, by an Admin say, none of them is.
        const { count } = await tx.match.updateMany({ where: { id: m.id, voidedAt: null }, data: { voidedAt: now } });
        if (count === 0) throw new Refused("already_void");
        await writeAuditEvent(
          { entityType: "Match", entityId: m.id, actionType: "undo_match", adminUserId: recorderUserId, clubId: m.clubId },
          tx,
        );
      }
    });
  } catch (err) {
    if (err instanceof Refused) return refuse(err.reason);
    throw err;
  }

  // The replay changes from the earliest of them. A failure doesn't undo the Undo; it's logged.
  const from = new Date(Math.min(...rows.map((m) => m.matchDate.getTime())));
  try {
    await runRecompute("admin", "auto: undo", from);
  } catch (err) {
    console.error("[undoMatches] Recompute failed:", err);
  }
  revalidateTag("command-data", "default");
  if (rows.some((m) => m.tag)) revalidateTag("event", "default");

  return { ok: true, matches: rows.map((m) => asSaved(m, recorderUserId)) };
}

function asSaved(
  m: {
    id: string;
    participants: { playerId: string; team: number; player: { displayName: string; userId: string | null } }[];
    games: { gameOrder: number; team1Score: number; team2Score: number }[];
  },
  recorderUserId: string,
): UndoneMatch {
  // The Recorder first in their Team, as the entry screen puts them.
  const team = (n: number) =>
    m.participants
      .filter((p) => p.team === n)
      .map((p) => ({ playerId: p.playerId, name: p.player.displayName, you: p.player.userId === recorderUserId }))
      .sort((a, b) => Number(b.you) - Number(a.you));
  const game = m.games.length === 1 ? m.games[0]! : null;
  return { id: m.id, team1: team(1), team2: team(2), score: game && { team1: game.team1Score, team2: game.team2Score } };
}
