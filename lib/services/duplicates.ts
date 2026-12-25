/**
 * The probable-duplicate rule (spec #15, "Duplicate check"), in one place for
 * every endpoint that saves or checks Matches.
 *
 * A probable duplicate is a non-Void Match with the same four Players in the
 * same two Teams (either Team listed first) and the same score (either way
 * round, following the Teams), recorded either on the same Club Day (club time
 * zone) or under the same Event in the last 7 days. It is reported whoever
 * recorded the earlier Match, the Recorder included.
 */

import { type PrismaClient } from "@/app/generated/prisma/client";
import { startOfClubDay, startOfNextClubDay } from "@/lib/time/club-day";
import { canonicalTeamsAndScore } from "@/lib/services/matchFingerprint";

const SAME_EVENT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/** The Match about to be saved. */
export interface MatchToCheck {
  team1: [string, string];
  team2: [string, string];
  games: { team1Score: number; team2Score: number }[];
  matchDate: Date;
  /** The Event (today a Tag), already trimmed, or null for none. */
  event: string | null;
  /** The Club's time zone, for its Club Day (#78); the Founders Club's when left out. */
  timeZone?: string;
}

/** An earlier Match, as read for the check. */
export interface EarlierMatch {
  id: string;
  matchDate: Date;
  tag: string | null;
  voidedAt: Date | null;
  enteredByUserId: string;
  enteredBy: { displayName: string };
  participants: { playerId: string; team: number }[];
  games: { team1Score: number; team2Score: number }[];
}

/** What the Recorder is told about the earlier Match. */
export interface ProbableDuplicate {
  id: string;
  matchDate: Date;
  event: string | null;
  recordedBy: string;
  recordedByYou: boolean;
}

/** The fields of an earlier Match the check reads. */
export const EARLIER_MATCH_SELECT = {
  id: true,
  matchDate: true,
  tag: true,
  voidedAt: true,
  enteredByUserId: true,
  enteredBy: { select: { displayName: true } },
  participants: { select: { playerId: true, team: true } },
  games: { select: { team1Score: true, team2Score: true } },
} as const;

function sameEventWindowStart(matchDate: Date): Date {
  return new Date(matchDate.getTime() - SAME_EVENT_WINDOW_MS);
}

/** True when `earlier` is a probable duplicate of `match`. Pure: it reads nothing. */
export function isProbableDuplicate(match: MatchToCheck, earlier: EarlierMatch): boolean {
  if (earlier.voidedAt) return false;

  const sameClubDay =
    earlier.matchDate >= startOfClubDay(match.matchDate, match.timeZone) &&
    earlier.matchDate < startOfNextClubDay(match.matchDate, match.timeZone);
  const sameEventRecently =
    match.event !== null &&
    earlier.tag === match.event &&
    earlier.matchDate >= sameEventWindowStart(match.matchDate);
  if (!sameClubDay && !sameEventRecently) return false;

  const team = (n: number) => earlier.participants.filter((p) => p.team === n).map((p) => p.playerId);
  const t1 = team(1);
  const t2 = team(2);
  if (t1.length !== 2 || t2.length !== 2) return false;

  const a = canonicalTeamsAndScore(match.team1, match.team2, match.games);
  const b = canonicalTeamsAndScore([t1[0], t1[1]], [t2[0], t2[1]], earlier.games);
  return a.teams === b.teams && a.scores === b.scores;
}

/** The Recorder-facing description of an earlier Match. */
export function describeEarlierMatch(earlier: EarlierMatch, recorderUserId: string): ProbableDuplicate {
  return {
    id: earlier.id,
    matchDate: earlier.matchDate,
    event: earlier.tag,
    recordedBy: earlier.enteredBy.displayName,
    recordedByYou: earlier.enteredByUserId === recorderUserId,
  };
}

/**
 * Finds the most recent probable duplicate of `match`, or null. The query
 * narrows to non-Void Matches with all four Players on the Club Day or under
 * the Event; isProbableDuplicate makes the final call.
 */
export async function findProbableDuplicate(
  db: Pick<PrismaClient, "match">,
  match: MatchToCheck,
  recorderUserId: string,
): Promise<ProbableDuplicate | null> {
  const players = [...match.team1, ...match.team2];
  const candidates = (await db.match.findMany({
    where: {
      voidedAt: null,
      AND: players.map((playerId) => ({ participants: { some: { playerId } } })),
      OR: [
        {
          matchDate: {
            gte: startOfClubDay(match.matchDate, match.timeZone),
            lt: startOfNextClubDay(match.matchDate, match.timeZone),
          },
        },
        ...(match.event
          ? [{ tag: match.event, matchDate: { gte: sameEventWindowStart(match.matchDate) } }]
          : []),
      ],
    },
    select: EARLIER_MATCH_SELECT,
    orderBy: { matchDate: "desc" },
  })) as EarlierMatch[];

  const found = candidates.find((earlier) => isProbableDuplicate(match, earlier));
  return found ? describeEarlierMatch(found, recorderUserId) : null;
}
