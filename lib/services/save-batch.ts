/**
 * Saves a checked batch of Matches (spec #15, "Recording a batch"), inside the
 * caller's transaction: the Club its first Match starts (#83), the Recorder's
 * own new Player, the batch's new Players, the Event, the Matches and the
 * Event's Roster. The checks are done before, in batch-check.
 */

import type { Prisma } from "@/app/generated/prisma/client";
import { isExistingPlayer, type CheckedBatch } from "@/lib/services/batch-check";
import { ensureEvent } from "@/lib/services/event-record";
import type { NewPlayer } from "@/lib/services/match-batch";
import { ownPlayerData, unclaimedPlayerData } from "@/lib/services/players";
import { addToRoster } from "@/lib/services/roster";
import { startClub, type Starter } from "@/lib/services/start-club";

type Teams = { team1: [string, string]; team2: [string, string] };

export interface BatchToSave {
  /** The Recorder, who starts the Club when there's none yet. */
  account: Starter & { emailVerifiedAt: Date | null };
  /** The open Club, or the one these Matches start, with no id yet. */
  club: { id: string; name: string; timeZone: string };
  startsClub: boolean;
  /** The Event as typed, or its own spelling when it exists. */
  tag: string | null;
  checked: Pick<CheckedBatch, "newNames" | "teamKeys" | "games" | "matchDates">;
  /** A Match's fingerprint once every Player in it has an id; null for one marked Keep. */
  fingerprintFor: (index: number, teams: Teams) => string | null;
}

export interface SavedBatch {
  matches: { id: string; matchDate: Date; createdAt: Date }[];
  /** The Unclaimed Players this batch created, for the Saved screen's Invites (#69). */
  newPlayers: NewPlayer[];
  /** The Club the Matches are in: the open one, or the one they started. */
  clubId: string;
  /** The Event's own spelling, or null. */
  tag: string | null;
}

export async function saveBatch(tx: Prisma.TransactionClient, batch: BatchToSave): Promise<SavedBatch> {
  const { account, startsClub, checked, fingerprintFor } = batch;
  const { newNames, teamKeys, games, matchDates } = checked;
  const userId = account.id;
  const clubId = startsClub ? (await startClub(tx, account, batch.club)).id : batch.club.id;

  // A new Player is created as a Member of the Club.
  const newIds = new Map<string, string>();
  const newPlayers: NewPlayer[] = [];
  if (teamKeys.some((t) => [...t.team1, ...t.team2].includes("me"))) {
    const mine = await tx.player.create({
      data: ownPlayerData(
        { userId, displayName: account.displayName, emailVerified: account.emailVerifiedAt != null },
        clubId,
      ),
    });
    newIds.set("me", mine.id);
  }
  for (const [key, name] of newNames) {
    const player = await tx.player.create({ data: unclaimedPlayerData(name, clubId) });
    newIds.set(`new:${key}`, player.id);
    newPlayers.push({ id: player.id, displayName: player.displayName });
  }
  const idOf = (key: string) => newIds.get(key) ?? key;

  // Everyone else in the Matches who isn't a Member of the Club becomes one.
  const existing = [...new Set(teamKeys.flatMap((t) => [...t.team1, ...t.team2]).filter(isExistingPlayer))];
  if (existing.length > 0) {
    await tx.clubMember.createMany({
      data: existing.map((playerId) => ({ clubId, playerId })),
      skipDuplicates: true,
    });
  }

  // The Event is created when a Match first uses it.
  const tag = batch.tag ? await ensureEvent(tx, batch.tag, userId, clubId) : null;

  const matches = [];
  for (const [i, keys] of teamKeys.entries()) {
    const team1 = keys.team1.map(idOf) as [string, string];
    const team2 = keys.team2.map(idOf) as [string, string];
    const match = await tx.match.create({
      data: {
        enteredByUserId: userId,
        matchDate: matchDates[i],
        clubId,
        tag,
        dataSource: "manual",
        fingerprint: fingerprintFor(i, { team1, team2 }),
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
    matches.push(match);
  }
  if (tag) {
    const played = teamKeys.flatMap((t) => [...t.team1, ...t.team2].map(idOf));
    await addToRoster(tx, tag, played, userId, "recorded", clubId);
  }
  return { matches, newPlayers, clubId, tag };
}
