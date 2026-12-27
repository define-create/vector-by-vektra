/**
 * Everything that's decided about a batch of Matches before it's saved (spec
 * #15, "Recording a batch"): who sent it, whether they may record each Match,
 * whether each Match is valid, and which are probable duplicates.
 *
 * POST /api/matches saves after these checks. POST /api/matches/check only
 * answers with the duplicates, for the review's cards. Nothing here writes.
 */

import { type NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { type Player, type PrismaClient } from "@/app/generated/prisma/client";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { findProbableDuplicate, type ProbableDuplicate } from "@/lib/services/duplicates";
import {
  parseBatch,
  problemText,
  scoreProblem,
  type Batch,
  type BatchMatch,
  type BatchProblem,
  type MatchProblem,
  type Slot,
} from "@/lib/services/match-batch";
import { canonicalTeamsAndScore } from "@/lib/services/matchFingerprint";
import { mayRecordForOthers, openClubOf } from "@/lib/services/open-club";
import { closedClubReply } from "@/lib/services/closed-club";

/** A Match that looks like one recorded earlier, like another in the batch, or both. */
export interface DuplicateEntry {
  index: number;
  sameAsIndex?: number;
  existing?: ProbableDuplicate;
}

type Refused = { refusal: NextResponse };

const refused = (status: number, body: object): Refused => ({ refusal: NextResponse.json(body, { status }) });

export const slotsOf = (m: BatchMatch): Slot[] => [...m.team1, ...m.team2];

/** A key that is a Player's id, not "me" or a new name. */
export const isExistingPlayer = (key: string) => key !== "me" && !key.startsWith("new:");

/** Who is asking, their open Club (#78), and the batch they sent. */
export async function readBatchRequest(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return refused(401, { error: "Unauthorized" });

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return refused(400, { error: "invalid_request", message: "Invalid JSON body" });
  }
  const parsed = parseBatch(raw);
  if (!parsed.ok) return refused(400, { error: "invalid_request", message: parsed.message });

  const account = await prisma.user.findUnique({ where: { id: session.user.id }, include: { player: true } });
  if (!account) return refused(404, { error: "User not found" });
  const userId = session.user.id;
  const club = await openClubOf(prisma, userId);
  // A closed Club is read-only (#85).
  if (club.closed) return { refusal: closedClubReply() } satisfies Refused;
  return {
    refusal: null,
    userId,
    account,
    club,
    trusted: await mayRecordForOthers(prisma, userId, club.id),
    batch: parsed.batch,
    /** The phone's time zone, for a Club its first Match starts (#83). */
    deviceTimeZone: (raw as { timeZone?: unknown }).timeZone,
  };
}

/**
 * A Player who left the Club, or was removed, isn't recorded in it again
 * (#85): they come back only with the join link. Players from elsewhere, who
 * were never Members, join it as they're recorded.
 */
export async function refuseLeftPlayers(
  db: Pick<PrismaClient, "clubMember">,
  clubId: string,
  players: Pick<Player, "id" | "displayName">[],
): Promise<Refused | null> {
  if (players.length === 0) return null;
  const left = await db.clubMember.findFirst({
    where: { clubId, playerId: { in: players.map((p) => p.id) }, leftAt: { not: null } },
    select: { playerId: true },
  });
  if (!left) return null;
  const name = players.find((p) => p.id === left.playerId)?.displayName ?? "A Player";
  return refused(403, { error: "left_club", message: `${name} isn't in this Club any more.` });
}

export interface CheckedBatch {
  refusal: null;
  /** The existing Players in the batch that were sent by id. */
  knownPlayers: Player[];
  /** Confirmed names that need a new Player: name key → name as first written. */
  newNames: Map<string, string>;
  /**
   * Who plays, per Match: a Player id, "me" for a Recorder who has no Player
   * yet, or "new:<name key>".
   */
  teamKeys: { team1: [string, string]; team2: [string, string] }[];
  games: { team1Score: number; team2Score: number }[][];
  /** One millisecond apart in batch order. */
  matchDates: Date[];
  duplicates: DuplicateEntry[];
}

/** Checks permission, then each Match, then duplicates. `event` is spelled as the Event is. */
export async function checkBatch(
  db: Pick<PrismaClient, "player" | "match">,
  matches: Batch["matches"],
  event: string | null,
  recorder: { userId: string; playerId: string | null; trusted: boolean },
  receivedAt: Date,
  /** The Club it's recorded in: typed names are looked up among its Members, and its day is used. */
  club: { id: string; timeZone?: string },
): Promise<Refused | CheckedBatch> {
  const timeZone = club.timeZone;
  // ---------------------------------------------------------------------------
  // 1. Permission: anyone but an Admin or a Scorekeeper must play in every
  //    Match they record.
  // ---------------------------------------------------------------------------
  const involvesRecorder = (m: BatchMatch) =>
    slotsOf(m).some((s) => s.kind === "me" || (s.kind === "player" && s.playerId === recorder.playerId));
  const notTheirs = recorder.trusted ? [] : matches.flatMap((m, i) => (involvesRecorder(m) ? [] : [i]));
  if (notTheirs.length > 0) {
    const message = "You can only record Matches you played in.";
    return refused(403, { error: "not_your_match", message, matches: notTheirs });
  }

  // ---------------------------------------------------------------------------
  // Resolve every slot to a key. A confirmed name reuses the Club's Unclaimed
  // Player of that name, ignoring case, as recording always has. When the Club
  // has several, the Recorder is asked which one (#80).
  // ---------------------------------------------------------------------------
  const allSlots = matches.flatMap(slotsOf);
  const requestedIds = [...new Set(allSlots.flatMap((s) => (s.kind === "player" ? [s.playerId] : [])))];
  // A Player sent by id must be, or have been, a Member of this Club, or be
  // the Recorder's own. Anyone else is not found here: saving would make them
  // a Member, and put them in reach of this Club's Admins. Someone new to the
  // Club comes in by a typed name, a Join link or an Invite.
  const found = requestedIds.length
    ? await db.player.findMany({
        where: { id: { in: requestedIds }, deletedAt: null },
        include: { clubMemberships: { where: { clubId: club.id }, select: { clubId: true } } },
      })
    : [];
  const knownPlayers: Player[] = found.filter(
    (p) => p.id === recorder.playerId || p.clubMemberships.some((m) => m.clubId === club.id),
  );
  const knownIds = new Set(knownPlayers.map((p) => p.id));

  const newNames = new Map<string, string>();
  const existingByName = new Map<string, string>(); // name key → reused Player id
  const ambiguous = new Map<string, string>(); // name key → the name, as the Club's Players spell it
  for (const s of allSlots) {
    if (s.kind !== "name" || !s.confirmed || newNames.has(s.key) || existingByName.has(s.key) || ambiguous.has(s.key)) {
      continue;
    }
    const existing = await db.player.findMany({
      where: {
        displayName: { equals: s.name, mode: "insensitive" },
        userId: null,
        claimed: false,
        deletedAt: null,
        clubMemberships: { some: { clubId: club.id, leftAt: null } },
      },
      orderBy: { createdAt: "asc" },
      take: 2,
    });
    if (existing.length > 1) ambiguous.set(s.key, existing[0]!.displayName);
    else if (existing.length === 1) existingByName.set(s.key, existing[0]!.id);
    else newNames.set(s.key, s.name);
  }

  const keyOf = (s: Slot): string => {
    if (s.kind === "me") return recorder.playerId ?? "me";
    if (s.kind === "player") return s.playerId;
    return existingByName.get(s.key) ?? `new:${s.key}`;
  };

  // ---------------------------------------------------------------------------
  // 2. Validate each Match.
  // ---------------------------------------------------------------------------
  const problems: BatchProblem[] = [];
  matches.forEach((m, index) => {
    const slots = slotsOf(m);
    const several = slots.find((s) => s.kind === "name" && ambiguous.has(s.key));
    if (several?.kind === "name") {
      problems.push({ index, problem: "which_player", name: ambiguous.get(several.key)! });
      return;
    }
    let problem: MatchProblem | null = null;
    if (slots.some((s) => s.kind === "name" && !s.confirmed)) problem = "unconfirmed_new_name";
    else if (slots.some((s) => s.kind === "player" && !knownIds.has(s.playerId))) problem = "player_not_found";
    else if (new Set(slots.map(keyOf)).size !== 4) problem = "players_not_distinct";
    else problem = scoreProblem(m.score);
    if (problem) problems.push({ index, problem });
  });
  if (problems.length > 0) {
    const message = problemText(problems[0].problem, problems[0].index, matches.length, problems[0].name);
    return refused(422, { error: "invalid_matches", message, problems });
  }

  // From here every score is two whole numbers.
  const games = matches.map((m) => [{ team1Score: m.score.team1 as number, team2Score: m.score.team2 as number }]);
  const teamKeys = matches.map((m) => ({
    team1: m.team1.map(keyOf) as [string, string],
    team2: m.team2.map(keyOf) as [string, string],
  }));
  const matchDates = matches.map((_, i) => new Date(receivedAt.getTime() + i));

  // ---------------------------------------------------------------------------
  // 3. Probable duplicates (lib/services/duplicates.ts), and two Matches in
  //    this batch that match each other. A Match marked Keep skips both.
  // ---------------------------------------------------------------------------
  const duplicates: DuplicateEntry[] = [];
  const canonical = teamKeys.map((t, i) => {
    const c = canonicalTeamsAndScore(t.team1, t.team2, games[i]);
    return `${c.teams}|${c.scores}`;
  });
  const earlier = new Map<string, ProbableDuplicate | null>(); // looked up once per distinct Match
  for (const [index, m] of matches.entries()) {
    if (m.keep) continue;
    const key = canonical[index];
    const sameAsIndex = canonical.indexOf(key);
    const { team1, team2 } = teamKeys[index];
    // A Match with a Player who doesn't exist yet can't have been recorded before.
    if (!earlier.has(key) && [...team1, ...team2].every(isExistingPlayer)) {
      const match = { team1, team2, games: games[index], matchDate: matchDates[index], event, timeZone };
      earlier.set(key, await findProbableDuplicate(db, match, recorder.userId));
    }
    const existing = earlier.get(key);
    if (sameAsIndex < index || existing) {
      duplicates.push({ index, ...(sameAsIndex < index && { sameAsIndex }), ...(existing && { existing }) });
    }
  }

  return { refusal: null, knownPlayers, newNames, teamKeys, games, matchDates, duplicates };
}
