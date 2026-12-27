/**
 * Shared fixtures for the POST /api/matches (batch) route tests. Made-up names
 * only: the repo is public. Each test file still declares its own jest.mock
 * calls, which must sit in the test file itself.
 */

import { NextRequest } from "next/server";
import { fakeEvents } from "@/lib/services/fake-events";

export const ME_USER = "user-me";
export const OTHER_USER = "user-other";

// A Member of the Founders Club, which the open Club reads (#83).
export const ME = {
  id: "p1",
  displayName: "Avery",
  userId: ME_USER,
  claimed: true,
  deletedAt: null,
  clubMemberships: [{ clubId: "founders-club" }],
};
// Everyone else is a Member of the Founders Club too, except Glenn.
const founder = { deletedAt: null, clubMemberships: [{ clubId: "founders-club" }] };
export const PARTNER = { id: "p2", displayName: "Blake", userId: null, claimed: false, ...founder };
export const OPP1 = { id: "p3", displayName: "Casey", userId: "user-3", claimed: true, ...founder };
export const OPP2 = { id: "p4", displayName: "Drew", userId: null, claimed: false, ...founder };
export const OTHER1 = { id: "p5", displayName: "Emery", userId: null, claimed: false, ...founder };
export const OTHER2 = { id: "p6", displayName: "Finn", userId: null, claimed: false, ...founder };
/** An Unclaimed Player of another Club, never in the Founders Club. */
export const OUTSIDER = {
  id: "p7",
  displayName: "Glenn",
  userId: null,
  claimed: false,
  deletedAt: null,
  clubMemberships: [{ clubId: "club-harbour" }],
};

export const KNOWN_PLAYERS = [ME, PARTNER, OPP1, OPP2, OTHER1, OTHER2, OUTSIDER];

/** A lookup of Players by id, as the Match check makes it, with the Club whose memberships it reads. */
export type PlayerLookup = { where: { id?: { in: string[] } }; include?: { clubMemberships: { where: { clubId: string } } } };

/**
 * The Players asked for by id, for a Correction or a Dispute: each is a
 * Member of the Club asked about, whichever it is, except Glenn, who is only
 * ever in his own Club.
 */
export function membersById(args: PlayerLookup) {
  const clubId = args.include?.clubMemberships.where.clubId;
  return KNOWN_PLAYERS.filter((p) => args.where.id?.in.includes(p.id)).map((p) => ({
    ...p,
    clubMemberships: p === OUTSIDER ? p.clubMemberships.filter((m) => m.clubId === clubId) : [{ clubId }],
  }));
}

export type Slot = { playerId: string } | { name: string; confirmed?: boolean } | { me: true };

export interface BatchMatch {
  team1: Slot[];
  team2: Slot[];
  score: { team1: number; team2: number };
  keep?: boolean;
}

export const id = (playerId: string): Slot => ({ playerId });

/** Me and my partner beat Casey and Drew 11–9. */
export function myMatch(over: Partial<BatchMatch> = {}): BatchMatch {
  return {
    team1: [{ me: true }, id(PARTNER.id)],
    team2: [id(OPP1.id), id(OPP2.id)],
    score: { team1: 11, team2: 9 },
    ...over,
  };
}

export function batchRequest(body: unknown): NextRequest {
  return new NextRequest("http://localhost/api/matches", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

/** An earlier Match as the duplicate lookup reads it. Defaults: the same Match as myMatch(), recorded by someone else. */
export function earlierMatch(over: {
  id?: string;
  matchDate?: string;
  tag?: string | null;
  voidedAt?: Date | null;
  enteredByUserId?: string;
  recorderName?: string;
  team1?: [string, string];
  team2?: [string, string];
  score?: [number, number];
} = {}) {
  const team1 = over.team1 ?? [ME.id, PARTNER.id];
  const team2 = over.team2 ?? [OPP1.id, OPP2.id];
  const [s1, s2] = over.score ?? [11, 9];
  return {
    id: over.id ?? "earlier-match",
    matchDate: new Date(over.matchDate ?? "2026-03-31T11:00:00.000Z"),
    tag: over.tag ?? null,
    voidedAt: over.voidedAt ?? null,
    enteredByUserId: over.enteredByUserId ?? OTHER_USER,
    enteredBy: { displayName: over.recorderName ?? "Gray" },
    participants: [
      { playerId: team1[0], team: 1 },
      { playerId: team1[1], team: 1 },
      { playerId: team2[0], team: 2 },
      { playerId: team2[1], team: 2 },
    ],
    games: [{ team1Score: s1, team2Score: s2 }],
  };
}

/** Freeze the clock at `iso`, leaving promise scheduling alone. */
export function at(iso: string) {
  jest.useFakeTimers({ now: new Date(iso), doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
}

/**
 * A fake transaction client that records what the route creates. Matches get
 * ids m0, m1, …; new Players get ids new-0, new-1, …. Pass `events` to start
 * with Events already there.
 */
export function fakeTx(events = fakeEvents()) {
  let matchCount = 0;
  let playerCount = 0;
  const tx = {
    event: events.table,
    match: {
      create: jest.fn().mockImplementation(async ({ data }: { data: { matchDate: Date } }) => ({
        id: `m${matchCount++}`,
        matchDate: data.matchDate,
        createdAt: new Date(),
      })),
    },
    player: {
      create: jest.fn().mockImplementation(async ({ data }: { data: { displayName: string; userId?: string | null } }) => ({
        id: `new-${playerCount++}`,
        displayName: data.displayName,
        userId: data.userId ?? null,
      })),
    },
    matchParticipant: { createMany: jest.fn() },
    clubMember: { createMany: jest.fn(), create: jest.fn() },
    game: { createMany: jest.fn() },
    rosterEntry: { createMany: jest.fn() },
    // A first Match starts a Club (#83), counting the limit again with the
    // Account's row locked.
    $queryRaw: jest.fn<Promise<unknown[]>, unknown[]>(async () => []),
    club: {
      count: jest.fn(async () => 0),
      create: jest.fn(async ({ data }: { data: { name: string; timeZone: string } }) => ({
        id: "club-new",
        name: data.name,
        timeZone: data.timeZone,
      })),
    },
    clubRole: { create: jest.fn() },
    user: { update: jest.fn() },
  };
  return tx;
}
