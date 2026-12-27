import { type NextRequest, NextResponse, after } from "next/server";
import { revalidateTag } from "next/cache";
import { prisma } from "@/lib/db";
import { isGuest } from "@/lib/guests";
import { guestLimitMessage, guestMatchesLeftToday } from "@/lib/services/guest-limit";
import { computeMatchFingerprint } from "@/lib/services/matchFingerprint";
import { EARLIER_MATCH_SELECT, describeEarlierMatch, type EarlierMatch } from "@/lib/services/duplicates";
import {
  checkBatch,
  isExistingPlayer,
  readBatchRequest,
  refuseLeftPlayers,
  slotsOf,
  type DuplicateEntry,
} from "@/lib/services/batch-check";
import { countMatchesToday, type EventClub } from "@/lib/services/event-choice";
import { findEventName, TagTaken } from "@/lib/services/event-record";
import { runRecompute } from "@/lib/services/recompute";
import { correctionWindowEnd } from "@/lib/correction-window";
import { matchEntryLimiterTrusted, matchEntryLimiterUser } from "@/lib/rate-limit";
import { NO_CLUB, clubNameFor } from "@/lib/clubs";
import { ClubLimitReached, clubTimeZone, clubsLeftToStart } from "@/lib/services/start-club";
import { getNewPlayerState } from "@/lib/services/preview-mode";
import { saveBatch, type SavedBatch } from "@/lib/services/save-batch";
import { flagHighVolume } from "@/lib/services/high-volume";
import { clubLimitReply, refusalReply, tagTakenReply } from "@/lib/replies";
import { overLimit } from "@/lib/limit-reply";

// ---------------------------------------------------------------------------
// POST /api/matches — records a batch of Matches (spec #15, "Recording a batch")
//
// Every way of recording saves through here; today's screen sends a batch of
// one. The request carries the Event and an ordered list of Matches (see
// lib/services/match-batch.ts). The server, in order: checks permission per
// Match, validates each Match and checks for probable duplicates (all three in
// lib/services/batch-check.ts), saves the whole batch in one transaction dated
// at the time received (one millisecond apart in batch order), answers, and
// recalculates Ratings once, after the response. Any refusal saves nothing.
// ---------------------------------------------------------------------------

const LOG = "[POST /api/matches]";

function duplicateResponse(duplicates: DuplicateEntry[]) {
  return NextResponse.json(
    { error: "duplicate_match", message: "This Match looks like one already recorded.", duplicates },
    { status: 409 },
  );
}

/** For the slides at a New Player's first Done (#102). */
interface RecorderProgress {
  /** The Recorder's Matches left to a Rating, with these counted: while there are some, Done opens the slides. */
  matchesToRating: number;
  /** This is the Recorder's first Match: slide 1 says "Your first Match is in". */
  recorderFirstMatch: boolean;
}

const NO_SLIDES: RecorderProgress = { matchesToRating: 0, recorderFirstMatch: false };

/**
 * Where the Recorder stands after the save. The Matches are saved by now, so
 * a failed lookup answers no slides rather than a failed save.
 */
async function recorderProgress(userId: string): Promise<RecorderProgress> {
  try {
    const state = await getNewPlayerState(userId);
    return { matchesToRating: state.matchesToRating, recorderFirstMatch: state.matchCount === 1 };
  } catch (err) {
    console.error(`${LOG} New Player lookup failed:`, err);
    return NO_SLIDES;
  }
}

export async function POST(req: NextRequest) {
  const receivedAt = new Date();
  try {
    const request = await readBatchRequest(req);
    if (request.refusal) return refusalReply(request.refusal);
    const { userId, account, batch } = request;
    const { matches } = batch;

    // An Account in no Club starts one with its first Match (#83, ADR 0005):
    // named for the Recorder, in the phone's time zone, with them as its Admin,
    // so they may record a Match they didn't play in. It's created in the
    // transaction below, so a save that fails creates no Club.
    const startsClub = request.club.id === NO_CLUB;
    if (startsClub && (await clubsLeftToStart(prisma, account)) < 1) return clubLimitReply(account);
    const club = startsClub
      ? { id: NO_CLUB, name: clubNameFor(account.displayName), timeZone: clubTimeZone(request.deviceTimeZone) }
      : request.club;
    const trusted = request.trusted || startsClub;

    // A Guest records at most 3 Matches per Club Day in each Club (#62). A
    // group that would go over is refused whole, before the hourly limit
    // counts it. Every Match is recorded in the open Club (#78).
    if (isGuest(account)) {
      const left = await guestMatchesLeftToday(userId, club.id, receivedAt);
      if (matches.length > left) {
        return NextResponse.json(
          { error: "guest_limit", message: guestLimitMessage(left, matches.length) },
          { status: 403 },
        );
      }
    }

    // Checked here, not in proxy.ts, which can't tell who is a Scorekeeper.
    const limited = await overLimit(
      trusted ? matchEntryLimiterTrusted : matchEntryLimiterUser,
      userId,
      "You've recorded a lot of Matches this hour.",
      matches.length,
    );
    if (limited) return limited;

    // An existing Event's own spelling, so one occasion never becomes two Events.
    const typedTag = batch.event ? await findEventName(prisma, batch.event, club.id) : null;

    const recorder = { userId, playerId: account.player?.id ?? null, trusted };
    const checked = await checkBatch(prisma, matches, typedTag, recorder, receivedAt, club);
    if (checked.refusal) return refusalReply(checked.refusal);
    const { knownPlayers, teamKeys, games, matchDates, duplicates } = checked;
    const left = await refuseLeftPlayers(prisma, club.id, knownPlayers);
    if (left) return refusalReply(left.refusal);
    if (duplicates.length > 0) return duplicateResponse(duplicates);

    // The stored fingerprint guards against two simultaneous saves of one Match.
    // A Match marked Keep stores none. Matches with a new Player get theirs once
    // the Player has an id. It uses the open Club's day.
    const fingerprintFor = (i: number, team1: [string, string], team2: [string, string]) =>
      matches[i].keep ? null : computeMatchFingerprint(team1, team2, matchDates[i], games[i], club.timeZone);
    const knownFingerprints = teamKeys.map((t, i) =>
      [...t.team1, ...t.team2].every(isExistingPlayer) ? fingerprintFor(i, t.team1, t.team2) : null,
    );

    // -------------------------------------------------------------------------
    // Save everything in one transaction.
    // -------------------------------------------------------------------------
    let saved: SavedBatch;
    try {
      saved = await prisma.$transaction(
        (tx) =>
          saveBatch(tx, {
            account,
            club,
            startsClub,
            tag: typedTag,
            checked,
            fingerprintFor: (i, { team1, team2 }) => fingerprintFor(i, team1, team2),
          }),
        { maxWait: 10_000, timeout: 30_000 },
      );
    } catch (err: unknown) {
      // Another Club was started at the same moment and used the last place.
      if (err instanceof ClubLimitReached) return clubLimitReply(account);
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
    const { matches: created, newPlayers, clubId, tag } = saved;

    // -------------------------------------------------------------------------
    // The high-volume flag, per Match, for everyone but Admins and
    //    Scorekeepers.
    // -------------------------------------------------------------------------
    if (!trusted) await flagHighVolume(userId, clubId, created);

    // -------------------------------------------------------------------------
    // Refresh cached screens now and once Ratings are recalculated, which
    //    happens once for the batch, after the response (#29).
    // -------------------------------------------------------------------------
    const involvedUserIds = new Set<string>();
    for (const p of knownPlayers) if (p.userId) involvedUserIds.add(p.userId);
    const recorderPlayed = matches.flatMap(slotsOf).some((s) => s.kind === "me");
    if (recorderPlayed) involvedUserIds.add(userId);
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
        eventMatchesToday: tag ? await countEventMatchesToday(tag, receivedAt, { id: clubId, timeZone: club.timeZone }) : null,
        // The Club this first Match started, for the Saved screen (#83).
        clubStarted: startsClub ? { id: clubId, name: club.name } : null,
        // Whoever recorded the Match may give its new Players their Invites,
        // except a Guest, who can't create Invites.
        newPlayers: isGuest(account) ? [] : newPlayers,
        ...(recorderPlayed ? await recorderProgress(userId) : NO_SLIDES),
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
    if (error instanceof TagTaken) return tagTakenReply(error, "Tap the Event at the top to choose another name.");
    console.error(`${LOG} Error:`, error);
    return NextResponse.json({ error: "Failed to record the Matches" }, { status: 500 });
  }
}

/**
 * The Event's Matches recorded this Club Day by anyone, for the Saved screen,
 * or null if counting fails: the Matches are saved either way.
 */
async function countEventMatchesToday(tag: string, now: Date, club: EventClub): Promise<number | null> {
  try {
    return await countMatchesToday(prisma, tag, now, club);
  } catch (err) {
    console.error(`${LOG} Counting today's Matches for the Event failed (non-fatal):`, err);
    return null;
  }
}
