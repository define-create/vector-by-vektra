/**
 * Settling a Dispute (spec #15, "Disputes"; ADR 0001). Accepting makes the
 * Match Void and records the right result as its Correction, with the same
 * Event and match date, so the replay keeps its place. Rejecting changes no
 * Match. Who may settle, and when, is for the caller to check.
 */

import { after } from "next/server";
import { revalidateTag } from "next/cache";
import type { DisputeStatus, Prisma } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/db";
import { nameKey } from "@/lib/name-key";
import { refusal, type Refusal } from "@/lib/refusal";
import { writeAuditEvent } from "@/lib/services/audit";
import { checkBatch, slotsOf } from "@/lib/services/batch-check";
import type { BatchMatch, Slot } from "@/lib/services/match-batch";
import { canonicalTeamsAndScore, computeMatchFingerprint } from "@/lib/services/matchFingerprint";
import { findOrCreateShadowPlayer } from "@/lib/services/players";
import { runRecompute } from "@/lib/services/recompute";
import { addToRoster } from "@/lib/services/roster";

type Outcome = Exclude<DisputeStatus, "open">;

const REFUSALS = {
  not_found: { status: 404, message: "Dispute not found." },
  already_settled: { status: 409, message: "This Dispute is already settled." },
  void: { status: 409, message: "This Match no longer counts, so its Dispute can’t be accepted." },
  needs_adjusting: {
    status: 422,
    message: "This result can’t be saved as it is: a Player in it was deleted or merged. An Admin needs to adjust it first.",
  },
  unchanged: { status: 422, message: "This is how the Match is recorded now. To leave it like that, reject the Dispute." },
  duplicate_match: { status: 409, message: "This Match looks like one already recorded." },
} as const;

type SettleRefusal = keyof typeof REFUSALS;

/** A Dispute settled, with its Correction when one was recorded, or why it wasn't. */
export type Settled =
  | { ok: true; outcome: Outcome; correctionId?: string | null }
  | { ok: false; refusal: Refusal };

const refuse = (error: SettleRefusal, more: object = {}): Settled => ({
  ok: false,
  refusal: refusal(REFUSALS[error].status, { error, message: REFUSALS[error].message, ...more }),
});

/** Thrown inside the transaction, so nothing of it is saved. */
class Refused extends Error {
  constructor(readonly reason: SettleRefusal) {
    super(reason);
  }
}

/**
 * Marks an open Dispute settled and writes its audit event, in the Match's
 * Club when given. False when it was settled already. `settledBy` is null
 * when nobody settled it: it expired.
 */
export async function markSettled(
  tx: Pick<Prisma.TransactionClient, "dispute" | "auditEvent">,
  dispute: { id: string; matchId: string; clubId?: string },
  settledBy: string | null,
  outcome: Outcome,
  correctionMatchId: string | null,
): Promise<boolean> {
  const { count } = await tx.dispute.updateMany({
    where: { id: dispute.id, status: "open" },
    data: { status: outcome, settledByUserId: settledBy, settledAt: new Date(), correctionMatchId },
  });
  if (count === 0) return false;
  await writeAuditEvent(
    {
      entityType: "Match",
      entityId: dispute.matchId,
      actionType: "settle_dispute",
      adminUserId: settledBy ?? undefined,
      metadata: { disputeId: dispute.id, outcome, correctionMatchId },
      clubId: dispute.clubId,
    },
    tx,
  );
  return true;
}

/**
 * For an Admin who voids or edits a disputed Match on the Matches page: that
 * settles its open Dispute too, as adjusted. Run it in the same transaction.
 */
export async function settleWithMatch(
  tx: Pick<Prisma.TransactionClient, "dispute" | "auditEvent">,
  matchId: string,
  settledBy: string,
  correctionMatchId: string | null,
  clubId?: string,
): Promise<void> {
  const open = await tx.dispute.findFirst({ where: { matchId, status: "open" }, select: { id: true } });
  if (open) await markSettled(tx, { id: open.id, matchId, clubId }, settledBy, "adjusted", correctionMatchId);
}

/** An Admin settles only their open Club's Disputes: another Club's is not found (#82). */
export interface SettleIn {
  /** The Club the Dispute's Match must be in; none for its Recorder accepting it. */
  inClub?: string;
}

export async function rejectDispute(disputeId: string, settledBy: string, { inClub }: SettleIn = {}): Promise<Settled> {
  const found = await prisma.dispute.findUnique({
    where: { id: disputeId },
    select: { id: true, matchId: true, match: { select: { clubId: true } } },
  });
  if (!found || (inClub && found.match.clubId !== inClub)) return refuse("not_found");
  const dispute = { id: found.id, matchId: found.matchId, clubId: found.match.clubId };
  const settled = await prisma.$transaction((tx) => markSettled(tx, dispute, settledBy, "rejected", null));
  return settled ? { ok: true, outcome: "rejected" } : refuse("already_settled");
}

/** A result's Teams and score before names are looked up, to compare two proposals. */
function asWritten(m: BatchMatch): string {
  const key = (s: Slot) => (s.kind === "player" ? s.playerId : s.kind === "name" ? `new:${s.key}` : "me");
  const { teams, scores } = canonicalTeamsAndScore(
    m.team1.map(key) as [string, string],
    m.team2.map(key) as [string, string],
    [{ team1Score: m.score.team1 as number, team2Score: m.score.team2 as number }],
  );
  return `${teams}|${scores}`;
}

/**
 * Accepts the proposal, or `adjusted` in its place. `keep` saves it although
 * the same Match seems to be recorded already.
 */
export async function acceptDispute(
  disputeId: string,
  settledBy: string,
  { adjusted = null, keep = false, inClub }: { adjusted?: BatchMatch | null; keep?: boolean } & SettleIn = {},
): Promise<Settled> {
  const found = await prisma.dispute.findUnique({
    where: { id: disputeId },
    select: {
      id: true,
      matchId: true,
      status: true,
      team1Score: true,
      team2Score: true,
      players: { select: { team: true, playerId: true, newName: true } },
      match: {
        select: {
          clubId: true,
          club: { select: { timeZone: true } },
          voidedAt: true,
          matchDate: true,
          tag: true,
          participants: { select: { playerId: true, team: true } },
          games: { select: { team1Score: true, team2Score: true } },
        },
      },
    },
  });
  if (!found || (inClub && found.match.clubId !== inClub)) return refuse("not_found");
  const dispute = { ...found, clubId: found.match.clubId };
  if (dispute.status !== "open") return refuse("already_settled");
  const { match, matchId } = dispute;
  const club = { id: match.clubId, timeZone: match.club.timeZone };
  if (match.voidedAt) return refuse("void");

  const proposedTeam = (n: number) =>
    dispute.players
      .filter((p) => p.team === n)
      .map((p): Slot =>
        p.newName !== null
          ? { kind: "name", name: p.newName, key: nameKey(p.newName), confirmed: true }
          : { kind: "player", playerId: p.playerId ?? "" }, // a Player since removed isn't found below
      ) as BatchMatch["team1"];
  const proposal: BatchMatch = {
    team1: proposedTeam(1),
    team2: proposedTeam(2),
    score: { team1: dispute.team1Score, team2: dispute.team2Score },
    keep,
  };
  const result = adjusted ? { ...adjusted, keep } : proposal;

  // The same checks as recording a Match, on the day it was played.
  const recorder = { userId: settledBy, playerId: null, trusted: true };
  const checked = await checkBatch(prisma, [result], match.tag, recorder, match.matchDate, club);
  if (checked.refusal) return adjusted ? { ok: false, refusal: checked.refusal } : refuse("needs_adjusting");
  const teams = checked.teamKeys[0]!;
  const games = checked.games[0]!;
  const outcome: Outcome = adjusted && asWritten(adjusted) !== asWritten(proposal) ? "adjusted" : "accepted";

  const recordedTeam = (n: number) =>
    match.participants.filter((p) => p.team === n).map((p) => p.playerId) as [string, string];
  const now = canonicalTeamsAndScore(recordedTeam(1), recordedTeam(2), match.games);
  const right = canonicalTeamsAndScore(teams.team1, teams.team2, games);
  if (now.teams === right.teams && now.scores === right.scores) {
    if (outcome === "adjusted") return refuse("unchanged");
    // The Recorder fixed it in the meantime: there's nothing left to correct.
    const settled = await prisma.$transaction((tx) => markSettled(tx, dispute, settledBy, outcome, null));
    return settled ? { ok: true, outcome, correctionId: null } : refuse("already_settled");
  }
  if (checked.duplicates.length > 0) return refuse("duplicate_match", { duplicates: checked.duplicates });

  let correctionId: string;
  try {
    correctionId = await prisma.$transaction(
      async (tx) => {
        // Only while it still counts. Its Event is read here, as it may just have been renamed.
        const { count } = await tx.match.updateMany({
          where: { id: matchId, voidedAt: null },
          data: { voidedAt: new Date() },
        });
        if (count === 0) throw new Refused("void");
        const { tag } = await tx.match.findUniqueOrThrow({ where: { id: matchId }, select: { tag: true } });

        const newIds = new Map<string, string>();
        for (const [key, name] of checked.newNames) {
          newIds.set(`new:${key}`, (await findOrCreateShadowPlayer(name, tx, match.clubId)).id);
        }
        const idsOf = (keys: [string, string]) => keys.map((k) => newIds.get(k) ?? k) as [string, string];
        const team1 = idsOf(teams.team1);
        const team2 = idsOf(teams.team2);

        const correction = await tx.match.create({
          data: {
            clubId: club.id,
            enteredByUserId: settledBy,
            matchDate: match.matchDate,
            tag,
            dataSource: "manual",
            fingerprint: keep ? null : computeMatchFingerprint(team1, team2, match.matchDate, games, club.timeZone),
            replacesMatchId: matchId,
            participants: {
              create: [
                ...team1.map((playerId) => ({ playerId, team: 1 })),
                ...team2.map((playerId) => ({ playerId, team: 2 })),
              ],
            },
            games: { create: [{ gameOrder: 1, ...games[0]! }] },
          },
          select: { id: true },
        });
        if (tag) await addToRoster(tx, tag, [...team1, ...team2], settledBy, "recorded", match.clubId);
        if (!(await markSettled(tx, dispute, settledBy, outcome, correction.id))) throw new Refused("already_settled");
        return correction.id;
      },
      { maxWait: 10_000, timeout: 30_000 },
    );
  } catch (err) {
    if (err instanceof Refused) return refuse(err.reason);
    // The same Match was recorded between the check and the save.
    if ((err as { code?: string }).code === "P2002") return refuse("duplicate_match", { duplicates: [] });
    throw err;
  }

  const refreshCachedScreens = () => {
    revalidateTag("command-data", "default");
    if (match.tag) revalidateTag("event", "default");
  };
  refreshCachedScreens();
  after(async () => {
    try {
      const run = await runRecompute("admin", `auto: dispute accepted (replaced ${matchId})`, match.matchDate);
      if (run.ratingsDeferred) console.warn("[settle dispute] Rating recalculation deferred to the nightly run.");
    } catch (err) {
      console.error("[settle dispute] Rating recalculation failed:", err);
    }
    refreshCachedScreens();
  });
  return { ok: true, outcome, correctionId };
}

/** Whether a result names "me", which means nobody when settling someone else's Dispute. */
export const namesMe = (m: BatchMatch) => slotsOf(m).some((s) => s.kind === "me");
