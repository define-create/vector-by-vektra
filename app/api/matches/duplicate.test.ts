/**
 * The probable-duplicate rule on POST /api/matches (#30).
 *
 * A probable duplicate is a non-Void Match with the same four Players in the
 * same two Teams (either Team listed first) and the same score (either way
 * round), recorded on the same Club Day (New York time) or under the same
 * Event in the last 7 days. It fires whoever recorded the earlier Match,
 * including the Recorder themselves. `force` skips it and stores no
 * fingerprint.
 */

import { NextRequest } from "next/server";

// ---------------------------------------------------------------------------
// Module mocks — must appear before imports of the mocked modules
// ---------------------------------------------------------------------------

jest.mock("next/server", () => ({
  ...jest.requireActual("next/server"),
  after: jest.fn(),
}));
jest.mock("next/cache", () => ({ revalidateTag: jest.fn() }));
jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/services/players", () => ({ findOrCreateShadowPlayer: jest.fn() }));
jest.mock("@/lib/services/recompute", () => ({
  runRecompute: jest.fn().mockResolvedValue({ ratingsDeferred: false }),
}));
jest.mock("@/lib/rate-limit", () => ({
  redis: {
    incr: jest.fn().mockResolvedValue(1),
    expire: jest.fn().mockResolvedValue(null),
    exists: jest.fn().mockResolvedValue(0),
    set: jest.fn().mockResolvedValue(null),
  },
  counterKey: (key: string) => `local:${key}`,
}));
jest.mock("@/lib/email", () => ({ sendFlagNotification: jest.fn() }));
jest.mock("@/lib/db", () => ({
  prisma: {
    user: { findUnique: jest.fn() },
    player: { findUnique: jest.fn() },
    match: { findMany: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
    $transaction: jest.fn(),
  },
}));

// ---------------------------------------------------------------------------
// Imports after mocks
// ---------------------------------------------------------------------------

import { POST } from "./route";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";

// ---------------------------------------------------------------------------
// Fixtures (made-up names)
// ---------------------------------------------------------------------------

const ME_USER = "user-me";
const OTHER_USER = "user-other";

const ME = { id: "p1", displayName: "Avery", userId: ME_USER, claimed: true };
const PARTNER = { id: "p2", displayName: "Blake", userId: null, claimed: false };
const OPP1 = { id: "p3", displayName: "Casey", userId: null, claimed: false };
const OPP2 = { id: "p4", displayName: "Drew", userId: null, claimed: false };

/** 8 am on Mar 31 in New York. */
const MORNING = "2026-03-31T12:00:00.000Z";

const MATCH_BODY = {
  matchDate: MORNING,
  partnerId: PARTNER.id,
  opponent1Id: OPP1.id,
  opponent2Id: OPP2.id,
  outcome: "win" as const,
  games: [{ gameOrder: 1, team1Score: 11, team2Score: 9 }],
};

function makeRequest(body: object): NextRequest {
  return new NextRequest("http://localhost/api/matches", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** An earlier Match as the duplicate lookup reads it. Defaults: the same Match, recorded by someone else. */
function earlier(overrides: {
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
  const team1 = overrides.team1 ?? [ME.id, PARTNER.id];
  const team2 = overrides.team2 ?? [OPP1.id, OPP2.id];
  const [s1, s2] = overrides.score ?? [11, 9];
  return {
    id: overrides.id ?? "earlier-match",
    matchDate: new Date(overrides.matchDate ?? "2026-03-31T11:00:00.000Z"),
    tag: overrides.tag ?? null,
    voidedAt: overrides.voidedAt ?? null,
    enteredByUserId: overrides.enteredByUserId ?? OTHER_USER,
    enteredBy: { displayName: overrides.recorderName ?? "Emery" },
    participants: [
      { playerId: team1[0], team: 1 },
      { playerId: team1[1], team: 1 },
      { playerId: team2[0], team: 2 },
      { playerId: team2[1], team: 2 },
    ],
    games: [{ team1Score: s1, team2Score: s2 }],
  };
}

let createMatch: jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: ME_USER, role: "user" } } as never);
  jest.mocked(prisma.user.findUnique).mockResolvedValue({ id: ME_USER, player: ME } as never);
  jest.mocked(prisma.player.findUnique).mockImplementation((async (args: { where: { id: string } }) =>
    [PARTNER, OPP1, OPP2].find((p) => p.id === args.where.id) ?? null) as never);
  jest.mocked(prisma.match.findMany).mockResolvedValue([] as never);

  createMatch = jest.fn().mockImplementation(async ({ data }: { data: { matchDate: Date } }) => ({
    id: "new-match",
    matchDate: data.matchDate,
    createdAt: new Date(),
  }));
  jest.mocked(prisma.$transaction).mockImplementation((async (fn: (tx: unknown) => unknown) =>
    fn({
      match: { create: createMatch },
      matchParticipant: { createMany: jest.fn() },
      game: { createMany: jest.fn() },
    })) as never);
});

/** The where clause the duplicate lookup sent to the database. */
function lookupWhere() {
  expect(prisma.match.findMany).toHaveBeenCalledTimes(1);
  return jest.mocked(prisma.match.findMany).mock.calls[0][0]!.where as {
    voidedAt: null;
    OR: Array<{ tag?: string; matchDate: { gte: Date; lt?: Date } }>;
  };
}

// ---------------------------------------------------------------------------
// Who is warned
// ---------------------------------------------------------------------------

describe("who is warned", () => {
  it("answers 409 naming the earlier Match's date, Event and Recorder", async () => {
    jest.mocked(prisma.match.findMany).mockResolvedValue([earlier({ tag: "Tuesday Ladder" })] as never);

    const res = await POST(makeRequest({ ...MATCH_BODY, tag: "Tuesday Ladder" }));

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: "duplicate_match",
      existingMatchId: "earlier-match",
      existing: {
        id: "earlier-match",
        matchDate: "2026-03-31T11:00:00.000Z",
        event: "Tuesday Ladder",
        recordedBy: "Emery",
        recordedByYou: false,
      },
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("warns the Recorder about their own earlier Match", async () => {
    jest.mocked(prisma.match.findMany).mockResolvedValue([
      earlier({ enteredByUserId: ME_USER, recorderName: "Avery" }),
    ] as never);

    const res = await POST(makeRequest(MATCH_BODY));
    const body = await res.json();

    expect(res.status).toBe(409);
    expect(body.existing).toMatchObject({ recordedBy: "Avery", recordedByYou: true });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Club Day
// ---------------------------------------------------------------------------

describe("the same Club Day, in club time", () => {
  it("looks up the New York day of an evening Match, not the next UTC day", async () => {
    // 01:30 UTC on Apr 1 is 9:30 pm on Mar 31 in New York.
    await POST(makeRequest({ ...MATCH_BODY, matchDate: "2026-04-01T01:30:00.000Z" }));

    expect(lookupWhere().OR).toContainEqual({
      matchDate: {
        gte: new Date("2026-03-31T04:00:00.000Z"),
        lt: new Date("2026-04-01T04:00:00.000Z"),
      },
    });
  });

  it("flags an evening Match against a morning one on the same Club Day, though the UTC dates differ", async () => {
    jest.mocked(prisma.match.findMany).mockResolvedValue([
      earlier({ matchDate: "2026-03-31T14:00:00.000Z" }), // 10 am Mar 31 in New York
    ] as never);

    const res = await POST(makeRequest({ ...MATCH_BODY, matchDate: "2026-04-01T01:30:00.000Z" }));

    expect(res.status).toBe(409);
  });

  it("doesn't flag the previous evening's Match, though the UTC date is the same", async () => {
    jest.mocked(prisma.match.findMany).mockResolvedValue([
      earlier({ matchDate: "2026-03-31T02:00:00.000Z" }), // 10 pm Mar 30 in New York
    ] as never);

    const res = await POST(makeRequest(MATCH_BODY));

    expect(res.status).toBe(201);
  });
});

// ---------------------------------------------------------------------------
// Event
// ---------------------------------------------------------------------------

describe("the same Event in the last 7 days", () => {
  const TODAY = "2026-03-31T16:00:00.000Z";

  it("looks up the Event's Matches from 7 days before", async () => {
    await POST(makeRequest({ ...MATCH_BODY, matchDate: TODAY, tag: "Tuesday Ladder" }));

    expect(lookupWhere().OR).toContainEqual({
      tag: "Tuesday Ladder",
      matchDate: { gte: new Date("2026-03-24T16:00:00.000Z") },
    });
  });

  it("only looks up the Club Day when there's no Event", async () => {
    await POST(makeRequest({ ...MATCH_BODY, matchDate: TODAY }));

    expect(lookupWhere().OR).toHaveLength(1);
  });

  it("flags a Match recorded under the same Event 5 days ago", async () => {
    jest.mocked(prisma.match.findMany).mockResolvedValue([
      earlier({ matchDate: "2026-03-26T23:00:00.000Z", tag: "Tuesday Ladder" }),
    ] as never);

    const res = await POST(makeRequest({ ...MATCH_BODY, matchDate: TODAY, tag: "Tuesday Ladder" }));

    expect(res.status).toBe(409);
  });

  it("doesn't flag a Match under the same Event 8 days ago", async () => {
    jest.mocked(prisma.match.findMany).mockResolvedValue([
      earlier({ matchDate: "2026-03-23T16:00:00.000Z", tag: "Tuesday Ladder" }),
    ] as never);

    const res = await POST(makeRequest({ ...MATCH_BODY, matchDate: TODAY, tag: "Tuesday Ladder" }));

    expect(res.status).toBe(201);
  });

  it("doesn't flag a Match from another day under a different Event", async () => {
    jest.mocked(prisma.match.findMany).mockResolvedValue([
      earlier({ matchDate: "2026-03-26T23:00:00.000Z", tag: "Friday Social" }),
    ] as never);

    const res = await POST(makeRequest({ ...MATCH_BODY, matchDate: TODAY, tag: "Tuesday Ladder" }));

    expect(res.status).toBe(201);
  });
});

// ---------------------------------------------------------------------------
// Same Teams, same score
// ---------------------------------------------------------------------------

describe("the same Teams and score", () => {
  it("flags the earlier Match with the Teams listed the other way round and the score flipped to match", async () => {
    jest.mocked(prisma.match.findMany).mockResolvedValue([
      earlier({ team1: [OPP2.id, OPP1.id], team2: [PARTNER.id, ME.id], score: [9, 11] }),
    ] as never);

    const res = await POST(makeRequest(MATCH_BODY));

    expect(res.status).toBe(409);
  });

  it("doesn't flag a rematch the other Team won", async () => {
    jest.mocked(prisma.match.findMany).mockResolvedValue([earlier({ score: [9, 11] })] as never);

    const res = await POST(makeRequest(MATCH_BODY));

    expect(res.status).toBe(201);
  });

  it("doesn't flag the same four Players in different Teams", async () => {
    jest.mocked(prisma.match.findMany).mockResolvedValue([
      earlier({ team1: [ME.id, OPP1.id], team2: [PARTNER.id, OPP2.id] }),
    ] as never);

    const res = await POST(makeRequest(MATCH_BODY));

    expect(res.status).toBe(201);
  });

  it("doesn't flag a different score", async () => {
    jest.mocked(prisma.match.findMany).mockResolvedValue([earlier({ score: [11, 7] })] as never);

    const res = await POST(makeRequest(MATCH_BODY));

    expect(res.status).toBe(201);
  });

  it("asks the database only for Matches with all four Players", async () => {
    await POST(makeRequest(MATCH_BODY));

    const where = JSON.stringify(lookupWhere());
    for (const id of [ME.id, PARTNER.id, OPP1.id, OPP2.id]) {
      expect(where).toContain(`"participants":{"some":{"playerId":"${id}"}}`);
    }
  });
});

// ---------------------------------------------------------------------------
// Void, force, and the stored fingerprint
// ---------------------------------------------------------------------------

describe("Void Matches", () => {
  it("asks only for non-Void Matches", async () => {
    await POST(makeRequest(MATCH_BODY));

    expect(lookupWhere().voidedAt).toBeNull();
  });

  it("never matches a Void Match", async () => {
    jest.mocked(prisma.match.findMany).mockResolvedValue([earlier({ voidedAt: new Date() })] as never);

    const res = await POST(makeRequest(MATCH_BODY));

    expect(res.status).toBe(201);
  });
});

describe("force", () => {
  it("skips the duplicate check and stores no fingerprint", async () => {
    jest.mocked(prisma.match.findMany).mockResolvedValue([earlier()] as never);

    const res = await POST(makeRequest({ ...MATCH_BODY, force: true }));

    expect(res.status).toBe(201);
    expect(prisma.match.findMany).not.toHaveBeenCalled();
    expect(createMatch.mock.calls[0][0].data.fingerprint).toBeNull();
  });
});

describe("the stored fingerprint", () => {
  it("uses the Club Day, not the UTC date", async () => {
    // 9:30 pm on Mar 31 in New York.
    const res = await POST(makeRequest({ ...MATCH_BODY, matchDate: "2026-04-01T01:30:00.000Z" }));

    expect(res.status).toBe(201);
    expect(createMatch.mock.calls[0][0].data.fingerprint).toBe("p1,p2;p3,p4;2026-03-31;11-9");
  });

  it("answers 409 with the earlier Match when a simultaneous save took the fingerprint first", async () => {
    jest.mocked(prisma.$transaction).mockRejectedValue({ code: "P2002", meta: { target: ["fingerprint"] } });
    jest.mocked(prisma.match.findFirst).mockResolvedValue(earlier({ id: "raced-match" }) as never);

    const res = await POST(makeRequest(MATCH_BODY));
    const body = await res.json();

    expect(res.status).toBe(409);
    expect(body).toMatchObject({
      error: "duplicate_match",
      existingMatchId: "raced-match",
      existing: { id: "raced-match", recordedBy: "Emery", recordedByYou: false },
    });
  });
});
