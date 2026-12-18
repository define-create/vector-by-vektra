import { type NextRequest, NextResponse, after } from "next/server";
import { revalidateTag } from "next/cache";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canonicalTeamsAndScore, computeMatchFingerprint } from "@/lib/services/matchFingerprint";
import {
  EARLIER_MATCH_SELECT,
  describeEarlierMatch,
  findProbableDuplicate,
  type EarlierMatch,
  type ProbableDuplicate,
} from "@/lib/services/duplicates";
import {
  parseBatch,
  problemText,
  scoreProblem,
  type BatchMatch,
  type MatchProblem,
  type Slot,
} from "@/lib/services/match-batch";
import { countMatchesToday } from "@/lib/services/event-choice";
import { ensureEvent, findEventName } from "@/lib/services/event-record";
import { addToRoster } from "@/lib/services/roster";
import { runRecompute } from "@/lib/services/recompute";
import { correctionWindowEnd } from "@/lib/correction-window";
import { canRecordForOthers } from "@/lib/services/scorekeepers";
import { redis, counterKey, matchEntryLimiterTrusted, matchEntryLimiterUser } from "@/lib/rate-limit";
import { sendFlagNotification } from "@/lib/email";

// ---------------------------------------------------------------------------
// POST /api/matches — records a batch of Matches (spec #15, "Recording a batch")
//
// Every way of recording saves through here; today's screen sends a batch of
// one. The request carries the Event and an ordered list of Matches (see
// lib/services/match-batch.ts). The server, in order: checks permission per
// Match, validates each Match, checks for probable duplicates, saves the whole
// batch in one transaction dated at the time received (one millisecond apart
// in batch order), answers, and recalculates Ratings once, after the response.
// Any refusal saves nothing.
// ---------------------------------------------------------------------------

const LOG = "[POST /api/matches]";

type DuplicateEntry = { index: number; existing: ProbableDuplicate } | { index: number; sameAsIndex: number };

function duplicateResponse(duplicates: DuplicateEntry[]) {
  return NextResponse.json(
    { error: "duplicate_match", message: "This Match looks like one already recorded.", duplicates },
    { status: 409 },
  );
}

const slotsOf = (m: BatchMatch): Slot[] => [...m.team1, ...m.team2];

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const userId = session.user.id;
  const receivedAt = new Date();

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_request", message: "Invalid JSON body" }, { status: 400 });
  }
  const parsed = parseBatch(raw);
  if (!parsed.ok) {
    return NextResponse.json({ error: "invalid_request", message: parsed.message }, { status: 400 });
  }
  const { event: typedEvent, matches } = parsed.batch;

  try {
    const userRecord = await prisma.user.findUnique({ where: { id: userId }, include: { player: true } });
    if (!userRecord) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    const trusted = canRecordForOthers(session.user.role, userRecord);
    const limited = await overHourlyLimit(userId, trusted);
    if (limited) return limited;

    const myPlayer = userRecord.player;
    // An existing Event's own spelling, so one occasion never becomes two Events.
    let tag = typedEvent ? await findEventName(prisma, typedEvent) : null;

    // -------------------------------------------------------------------------
    // 1. Permission: anyone but an Admin or a Scorekeeper must play in every
    //    Match they record.
    // -------------------------------------------------------------------------
    const involvesRecorder = (m: BatchMatch) =>
      slotsOf(m).some((s) => s.kind === "me" || (s.kind === "player" && s.playerId === myPlayer?.id));
    const notTheirs = trusted ? [] : matches.flatMap((m, i) => (involvesRecorder(m) ? [] : [i]));
    if (notTheirs.length > 0) {
      return NextResponse.json(
        { error: "not_your_match", message: "You can only record Matches you played in.", matches: notTheirs },
        { status: 403 },
      );
    }

    // -------------------------------------------------------------------------
    // Resolve every slot to a key: a Player id, "me" for a Recorder who has no
    // Player yet, or "new:<name key>" for a confirmed name with no Unclaimed
    // Player of that name (reused ignoring case, as recording always has).
    // -------------------------------------------------------------------------
    const allSlots = matches.flatMap(slotsOf);
    const requestedIds = [...new Set(allSlots.flatMap((s) => (s.kind === "player" ? [s.playerId] : [])))];
    const knownPlayers = requestedIds.length
      ? await prisma.player.findMany({ where: { id: { in: requestedIds }, deletedAt: null } })
      : [];
    const knownById = new Map(knownPlayers.map((p) => [p.id, p]));

    const newNames = new Map<string, string>(); // name key → name as first written
    const existingByName = new Map<string, string>(); // name key → reused Player id
    for (const s of allSlots) {
      if (s.kind !== "name" || !s.confirmed || newNames.has(s.key) || existingByName.has(s.key)) continue;
      const existing = await prisma.player.findFirst({
        where: {
          displayName: { equals: s.name, mode: "insensitive" },
          userId: null,
          claimed: false,
          deletedAt: null,
        },
        orderBy: { createdAt: "asc" },
      });
      if (existing) existingByName.set(s.key, existing.id);
      else newNames.set(s.key, s.name);
    }

    const keyOf = (s: Slot): string => {
      if (s.kind === "me") return myPlayer?.id ?? "me";
      if (s.kind === "player") return s.playerId;
      return existingByName.get(s.key) ?? `new:${s.key}`;
    };
    const isExistingPlayer = (key: string) => key !== "me" && !key.startsWith("new:");

    // -------------------------------------------------------------------------
    // 2. Validate each Match.
    // -------------------------------------------------------------------------
    const problems: { index: number; problem: MatchProblem }[] = [];
    matches.forEach((m, index) => {
      const slots = slotsOf(m);
      let problem: MatchProblem | null = null;
      if (slots.some((s) => s.kind === "name" && !s.confirmed)) problem = "unconfirmed_new_name";
      else if (slots.some((s) => s.kind === "player" && !knownById.has(s.playerId))) problem = "player_not_found";
      else if (new Set(slots.map(keyOf)).size !== 4) problem = "players_not_distinct";
      else problem = scoreProblem(m.score);
      if (problem) problems.push({ index, problem });
    });
    if (problems.length > 0) {
      return NextResponse.json(
        {
          error: "invalid_matches",
          message: problemText(problems[0].problem, problems[0].index, matches.length),
          problems,
        },
        { status: 422 },
      );
    }

    // From here every score is two whole numbers.
    const games = matches.map((m) => [{ team1Score: m.score.team1 as number, team2Score: m.score.team2 as number }]);
    const teamKeys = matches.map((m) => ({
      team1: m.team1.map(keyOf) as [string, string],
      team2: m.team2.map(keyOf) as [string, string],
    }));
    const matchDates = matches.map((_, i) => new Date(receivedAt.getTime() + i));

    // -------------------------------------------------------------------------
    // 3. Probable duplicates (lib/services/duplicates.ts), and two Matches in
    //    this batch that match each other. A Match marked Keep skips both.
    // -------------------------------------------------------------------------
    const duplicates: DuplicateEntry[] = [];
    const canonical = teamKeys.map((t, i) => {
      const c = canonicalTeamsAndScore(t.team1, t.team2, games[i]);
      return `${c.teams}|${c.scores}`;
    });
    for (const [index, m] of matches.entries()) {
      if (m.keep) continue;
      const sameAsIndex = canonical.findIndex((c, j) => j < index && c === canonical[index]);
      if (sameAsIndex >= 0) {
        duplicates.push({ index, sameAsIndex });
        continue;
      }
      // A Match with a Player who doesn't exist yet can't have been recorded before.
      const { team1, team2 } = teamKeys[index];
      if (![...team1, ...team2].every(isExistingPlayer)) continue;
      const existing = await findProbableDuplicate(
        prisma,
        { team1, team2, games: games[index], matchDate: matchDates[index], event: tag },
        userId,
      );
      if (existing) duplicates.push({ index, existing });
    }
    if (duplicates.length > 0) return duplicateResponse(duplicates);

    // The stored fingerprint guards against two simultaneous saves of one Match.
    // A Match marked Keep stores none. Matches with a new Player get theirs once
    // the Player has an id.
    const fingerprintFor = (i: number, team1: [string, string], team2: [string, string]) =>
      matches[i].keep ? null : computeMatchFingerprint(team1, team2, matchDates[i], games[i]);
    const knownFingerprints = teamKeys.map((t, i) =>
      [...t.team1, ...t.team2].every(isExistingPlayer) ? fingerprintFor(i, t.team1, t.team2) : null,
    );

    // -------------------------------------------------------------------------
    // 4. Save everything in one transaction.
    // -------------------------------------------------------------------------
    let created: { id: string; matchDate: Date; createdAt: Date }[];
    try {
      created = await prisma.$transaction(
        async (tx) => {
          const newIds = new Map<string, string>();
          if (teamKeys.some((t) => [...t.team1, ...t.team2].includes("me"))) {
            const mine = await tx.player.create({
              data: {
                userId,
                displayName: userRecord.displayName,
                claimed: true,
                claimedAt: new Date(),
                trustTier: userRecord.emailVerifiedAt ? "verified_email" : "unverified",
                rating: 1000,
              },
            });
            newIds.set("me", mine.id);
          }
          for (const [key, name] of newNames) {
            const player = await tx.player.create({
              data: { displayName: name, userId: null, claimed: false, trustTier: "unverified", rating: 1000 },
            });
            newIds.set(`new:${key}`, player.id);
          }
          const idOf = (key: string) => newIds.get(key) ?? key;

          // The Event is created when a Match first uses it.
          if (tag) tag = await ensureEvent(tx, tag, userId);

          const saved = [];
          for (const [i, keys] of teamKeys.entries()) {
            const team1 = keys.team1.map(idOf) as [string, string];
            const team2 = keys.team2.map(idOf) as [string, string];
            const match = await tx.match.create({
              data: {
                enteredByUserId: userId,
                matchDate: matchDates[i],
                tag,
                dataSource: "manual",
                fingerprint: knownFingerprints[i] ?? fingerprintFor(i, team1, team2),
              },
            });
            await tx.matchParticipant.createMany({
              data: [
                { matchId: match.id, playerId: team1[0], team: 1 },
                { matchId: match.id, playerId: team1[1], team: 1 },
                { matchId: match.id, playerId: team2[0], team: 2 },
                { matchId: match.id, playerId: team2[1], team: 2 },
              ],
            });
            await tx.game.createMany({
              data: [{ matchId: match.id, gameOrder: 1, ...games[i][0] }],
            });
            saved.push(match);
          }
          if (tag) {
            const played = teamKeys.flatMap((t) => [...t.team1, ...t.team2].map(idOf));
            await addToRoster(tx, tag, played, userId, "recorded");
          }
          return saved;
        },
        { maxWait: 10_000, timeout: 30_000 },
      );
    } catch (err: unknown) {
      const prismaErr = err as { code?: string; meta?: { target?: string[] } };
      if (prismaErr?.code === "P2002" && prismaErr?.meta?.target?.includes("fingerprint")) {
        // A simultaneous save of the same Match took the fingerprint first.
        const fingerprints = knownFingerprints.filter((f): f is string => f !== null);
        const conflicting = fingerprints.length
          ? ((await prisma.match.findFirst({
              where: { fingerprint: { in: fingerprints }, voidedAt: null },
              select: { ...EARLIER_MATCH_SELECT, fingerprint: true },
            })) as (EarlierMatch & { fingerprint: string | null }) | null)
          : null;
        if (conflicting) {
          const index = Math.max(0, knownFingerprints.indexOf(conflicting.fingerprint));
          return duplicateResponse([{ index, existing: describeEarlierMatch(conflicting, userId) }]);
        }
        return NextResponse.json(
          { error: "duplicate_match", message: "This Match was just recorded by someone else.", duplicates: [] },
          { status: 409 },
        );
      }
      throw err;
    }

    // -------------------------------------------------------------------------
    // 5. The high-volume flag, per Match, for everyone but Admins and
    //    Scorekeepers.
    // -------------------------------------------------------------------------
    if (!trusted) await flagHighVolume(userId, created);

    // -------------------------------------------------------------------------
    // 6. Refresh cached screens now and once Ratings are recalculated, which
    //    happens once for the batch, after the response (#29).
    // -------------------------------------------------------------------------
    const involvedUserIds = new Set<string>();
    for (const p of knownPlayers) if (p.userId) involvedUserIds.add(p.userId);
    if (allSlots.some((s) => s.kind === "me")) involvedUserIds.add(userId);
    const refreshCachedScreens = () => {
      for (const id of involvedUserIds) revalidateTag(`command-data:${id}`, "default");
      revalidateTag("command-data", "default");
      if (tag) revalidateTag("event", "default");
    };
    refreshCachedScreens();

    after(async () => {
      try {
        const result = await runRecompute("admin", "auto: new match", matchDates[0]);
        if (result.ratingsDeferred) {
          console.warn(
            `${LOG} Rating recalculation for ${created.length} new Match(es) deferred: another run is in progress. The nightly run will catch up.`,
          );
        }
      } catch (err) {
        console.error(`${LOG} Rating recalculation failed for ${created.length} new Match(es):`, err);
      }
      refreshCachedScreens();
    });

    return NextResponse.json(
      {
        ok: true,
        event: tag,
        eventMatchesToday: tag ? await countEventMatchesToday(tag, receivedAt) : null,
        matches: created.map((m) => ({
          id: m.id,
          matchDate: m.matchDate,
          createdAt: m.createdAt,
          editExpiresAt: correctionWindowEnd(m.createdAt),
        })),
      },
      { status: 201 },
    );
  } catch (error) {
    console.error(`${LOG} Error:`, error);
    return NextResponse.json({ error: "Failed to record the Matches" }, { status: 500 });
  }
}

/**
 * The refusal when this Account has saved too often in the last hour, or null.
 * It's checked here, not in proxy.ts, which can't tell who is a Scorekeeper.
 */
async function overHourlyLimit(userId: string, trusted: boolean): Promise<NextResponse | null> {
  try {
    const { success, reset } = await (trusted ? matchEntryLimiterTrusted : matchEntryLimiterUser).limit(userId);
    if (success) return null;
    const seconds = Math.max(1, Math.ceil((reset - Date.now()) / 1000));
    const minutes = Math.ceil(seconds / 60);
    return NextResponse.json(
      {
        error: "too_many_requests",
        message: `You've recorded a lot of Matches this hour. Please try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`,
      },
      { status: 429, headers: { "Retry-After": String(seconds) } },
    );
  } catch {
    return null; // Upstash unavailable: fail open
  }
}

/**
 * The Event's Matches recorded this Club Day by anyone, for the Saved screen,
 * or null if counting fails: the Matches are saved either way.
 */
async function countEventMatchesToday(tag: string, now: Date): Promise<number | null> {
  try {
    return await countMatchesToday(prisma, tag, now);
  } catch (err) {
    console.error(`${LOG} Counting today's Matches for the Event failed (non-fatal):`, err);
    return null;
  }
}

/**
 * Flags each Match past the tenth one an Account records in an hour, and emails
 * the Admins once an hour per Account. Failures here never block the save.
 */
async function flagHighVolume(userId: string, created: { id: string; matchDate: Date }[]) {
  try {
    const anomalyKey = counterKey(`match-anomaly:${userId}`);
    const notifKey = counterKey(`flag-notif:${userId}`);
    let notified = false;
    for (const match of created) {
      const count = await redis.incr(anomalyKey);
      if (count === 1) await redis.expire(anomalyKey, 3600);
      if (count <= 10) continue;

      await prisma.match.update({
        where: { id: match.id },
        data: { flaggedAt: new Date(), flagReason: "anomaly:high_volume" },
      });

      if (notified || (await redis.exists(notifKey))) {
        notified = true;
        continue;
      }
      const admins = await prisma.user.findMany({ where: { role: "admin" }, select: { email: true } });
      const user = await prisma.user.findUnique({ where: { id: userId }, select: { handle: true, displayName: true } });
      if (admins.length > 0 && user) {
        await sendFlagNotification({
          flaggedUserHandle: user.handle,
          flaggedUserDisplayName: user.displayName,
          matchId: match.id,
          matchDate: match.matchDate,
          matchCountInWindow: count,
          adminEmails: admins.map((a) => a.email),
        });
      }
      await redis.set(notifKey, "1", { ex: 3600 });
      notified = true;
    }
  } catch (err) {
    console.error(`${LOG} Anomaly detection error (non-fatal):`, err);
  }
}
