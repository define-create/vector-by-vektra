/**
 * The probable-duplicate rule on POST /api/matches (#30, batch shape #32).
 *
 * A probable duplicate is a non-Void Match with the same four Players in the
 * same two Teams (either Team listed first) and the same score (either way
 * round), recorded on the same Club Day (New York time) or under the same
 * Event in the last 7 days. It fires whoever recorded the earlier Match,
 * including the Recorder themselves. Two Matches in one batch that match each
 * other are flagged too. A Match marked Keep skips the check and stores no
 * fingerprint.
 */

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
    user: { findUnique: jest.fn(), findMany: jest.fn() },
    player: { findMany: jest.fn(), findFirst: jest.fn() },
    match: { findMany: jest.fn(), findFirst: jest.fn(), update: jest.fn(), count: jest.fn().mockResolvedValue(0) },
    event: { findUnique: jest.fn().mockResolvedValue(null) },
    // The open Club (#78): none chosen, so the Founders Club, in its own time zone.
    club: { findUnique: jest.fn() },
    // Nobody in the Matches has left the open Club (#85).
    clubMember: { findFirst: jest.fn(async () => null) },
    $transaction: jest.fn(),
  },
}));

// ---------------------------------------------------------------------------
// Imports after mocks
// ---------------------------------------------------------------------------

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { clubRoleTable, type HeldRole } from "@/lib/testing/club-role-table";

// Nobody here holds a Club role (#77): an ordinary Player records.
const roles: HeldRole[] = [];

let sameName: object[] = [];
beforeEach(() => {
  roles.splice(0, roles.length);
  Object.assign(prisma, { clubRole: clubRoleTable(roles) });
});
import { POST } from "./route";
import {
  ME,
  ME_USER,
  PARTNER,
  OPP1,
  OPP2,
  KNOWN_PLAYERS,
  at,
  batchRequest,
  earlierMatch,
  fakeTx,
  id,
  myMatch,
} from "./test-fixtures";

let tx: ReturnType<typeof fakeTx>;

beforeEach(() => {
  jest.clearAllMocks();
  at("2026-03-31T12:00:00.000Z"); // 8 am Mar 31 in New York
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: ME_USER, role: "user" } } as never);
  jest.mocked(prisma.user.findUnique).mockResolvedValue({ id: ME_USER, displayName: "Avery", player: ME } as never);
  sameName = [];
  // Players asked for by id, or the Club's Unclaimed Players with a typed name (#80).
  jest.mocked(prisma.player.findMany).mockImplementation((async (args: { where: { id?: { in: string[] } } }) =>
    args.where.id ? KNOWN_PLAYERS.filter((p) => args.where.id!.in.includes(p.id)) : sameName) as never);
  jest.mocked(prisma.player.findFirst).mockResolvedValue(null);
  jest.mocked(prisma.match.findMany).mockResolvedValue([] as never);
  tx = fakeTx();
  jest.mocked(prisma.$transaction).mockImplementation((async (fn: (t: unknown) => unknown) => fn(tx)) as never);
});

afterEach(() => {
  jest.useRealTimers();
});

const post = (body: unknown) => POST(batchRequest(body));
const one = (over = {}, event: string | null = null) => post({ event, matches: [myMatch(over)] });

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
  it("answers 409 naming each duplicate's earlier date, Event and Recorder", async () => {
    jest.mocked(prisma.match.findMany).mockResolvedValue([earlierMatch({ tag: "Tuesday Ladder" })] as never);

    const res = await one({}, "Tuesday Ladder");

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: "duplicate_match",
      message: expect.any(String),
      duplicates: [
        {
          index: 0,
          existing: {
            id: "earlier-match",
            matchDate: "2026-03-31T11:00:00.000Z",
            event: "Tuesday Ladder",
            recordedBy: "Gray",
            recordedByYou: false,
          },
        },
      ],
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("warns the Recorder about their own earlier Match", async () => {
    jest.mocked(prisma.match.findMany).mockResolvedValue([
      earlierMatch({ enteredByUserId: ME_USER, recorderName: "Avery" }),
    ] as never);

    const res = await one();
    const body = await res.json();

    expect(res.status).toBe(409);
    expect(body.duplicates[0].existing).toMatchObject({ recordedBy: "Avery", recordedByYou: true });
  });
});

// ---------------------------------------------------------------------------
// Club Day
// ---------------------------------------------------------------------------

describe("the same Club Day, in club time", () => {
  it("looks up the New York day of an evening Match, not the next UTC day", async () => {
    at("2026-04-01T01:30:00.000Z"); // 9:30 pm Mar 31 in New York

    await one();

    expect(lookupWhere().OR).toContainEqual({
      matchDate: {
        gte: new Date("2026-03-31T04:00:00.000Z"),
        lt: new Date("2026-04-01T04:00:00.000Z"),
      },
    });
  });

  it("flags an evening Match against a morning one on the same Club Day, though the UTC dates differ", async () => {
    at("2026-04-01T01:30:00.000Z");
    jest.mocked(prisma.match.findMany).mockResolvedValue([
      earlierMatch({ matchDate: "2026-03-31T14:00:00.000Z" }), // 10 am Mar 31 in New York
    ] as never);

    expect((await one()).status).toBe(409);
  });

  it("doesn't flag the previous evening's Match, though the UTC date is the same", async () => {
    jest.mocked(prisma.match.findMany).mockResolvedValue([
      earlierMatch({ matchDate: "2026-03-31T02:00:00.000Z" }), // 10 pm Mar 30 in New York
    ] as never);

    expect((await one()).status).toBe(201);
  });
});

// ---------------------------------------------------------------------------
// Event
// ---------------------------------------------------------------------------

describe("the same Event in the last 7 days", () => {
  beforeEach(() => at("2026-03-31T16:00:00.000Z"));

  it("looks up the Event's Matches from 7 days before", async () => {
    await one({}, "Tuesday Ladder");

    expect(lookupWhere().OR).toContainEqual({
      tag: "Tuesday Ladder",
      matchDate: { gte: new Date("2026-03-24T16:00:00.000Z") },
    });
  });

  it("only looks up the Club Day when there's no Event", async () => {
    await one();

    expect(lookupWhere().OR).toHaveLength(1);
  });

  it("flags a Match recorded under the same Event 5 days ago", async () => {
    jest.mocked(prisma.match.findMany).mockResolvedValue([
      earlierMatch({ matchDate: "2026-03-26T23:00:00.000Z", tag: "Tuesday Ladder" }),
    ] as never);

    expect((await one({}, "Tuesday Ladder")).status).toBe(409);
  });

  it("doesn't flag a Match under the same Event 8 days ago", async () => {
    jest.mocked(prisma.match.findMany).mockResolvedValue([
      earlierMatch({ matchDate: "2026-03-23T16:00:00.000Z", tag: "Tuesday Ladder" }),
    ] as never);

    expect((await one({}, "Tuesday Ladder")).status).toBe(201);
  });

  it("doesn't flag a Match from another day under a different Event", async () => {
    jest.mocked(prisma.match.findMany).mockResolvedValue([
      earlierMatch({ matchDate: "2026-03-26T23:00:00.000Z", tag: "Friday Social" }),
    ] as never);

    expect((await one({}, "Tuesday Ladder")).status).toBe(201);
  });
});

// ---------------------------------------------------------------------------
// Same Teams, same score
// ---------------------------------------------------------------------------

describe("the same Teams and score", () => {
  it("flags the earlier Match with the Teams listed the other way round and the score flipped to match", async () => {
    jest.mocked(prisma.match.findMany).mockResolvedValue([
      earlierMatch({ team1: [OPP2.id, OPP1.id], team2: [PARTNER.id, ME.id], score: [9, 11] }),
    ] as never);

    expect((await one()).status).toBe(409);
  });

  it("doesn't flag a rematch the other Team won", async () => {
    jest.mocked(prisma.match.findMany).mockResolvedValue([earlierMatch({ score: [9, 11] })] as never);

    expect((await one()).status).toBe(201);
  });

  it("doesn't flag the same four Players in different Teams", async () => {
    jest.mocked(prisma.match.findMany).mockResolvedValue([
      earlierMatch({ team1: [ME.id, OPP1.id], team2: [PARTNER.id, OPP2.id] }),
    ] as never);

    expect((await one()).status).toBe(201);
  });

  it("doesn't flag a different score", async () => {
    jest.mocked(prisma.match.findMany).mockResolvedValue([earlierMatch({ score: [11, 7] })] as never);

    expect((await one()).status).toBe(201);
  });

  it("asks the database only for Matches with all four Players", async () => {
    await one();

    const where = JSON.stringify(lookupWhere());
    for (const playerId of [ME.id, PARTNER.id, OPP1.id, OPP2.id]) {
      expect(where).toContain(`"participants":{"some":{"playerId":"${playerId}"}}`);
    }
  });

  it("doesn't look up a Match with a new Player, which can't have been recorded before", async () => {
    await one({ team2: [id(OPP1.id), { name: "Harper", confirmed: true }] });

    expect(prisma.match.findMany).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Within one batch
// ---------------------------------------------------------------------------

describe("duplicates within one batch", () => {
  it("flags the second of two matching Matches, naming the first", async () => {
    const res = await post({
      matches: [myMatch(), myMatch({ team1: [id(OPP2.id), id(OPP1.id)], team2: [id(PARTNER.id), { me: true }], score: { team1: 9, team2: 11 } })],
    });

    expect(res.status).toBe(409);
    expect((await res.json()).duplicates).toEqual([{ index: 1, sameAsIndex: 0 }]);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("counts the same new name in two Matches as the same Player", async () => {
    const harper = { name: "Harper", confirmed: true };

    const res = await post({
      matches: [myMatch({ team2: [id(OPP1.id), harper] }), myMatch({ team2: [id(OPP1.id), { ...harper, name: "harper" }] })],
    });

    expect(res.status).toBe(409);
  });

  it("says when both also match an earlier one, which it looks up once", async () => {
    jest.mocked(prisma.match.findMany).mockResolvedValue([earlierMatch()] as never);

    const { duplicates } = await (await post({ matches: [myMatch(), myMatch()] })).json();

    expect(duplicates).toMatchObject([
      { index: 0, existing: { id: "earlier-match" } },
      { index: 1, sameAsIndex: 0, existing: { id: "earlier-match" } },
    ]);
    expect(prisma.match.findMany).toHaveBeenCalledTimes(1);
  });

  it("saves both when the second is marked Keep, which stores no fingerprint", async () => {
    const res = await post({ matches: [myMatch(), myMatch({ keep: true })] });

    expect(res.status).toBe(201);
    const stored = tx.match.create.mock.calls.map(([{ data }]: [{ data: { fingerprint: string | null } }]) => data.fingerprint);
    expect(stored).toEqual([expect.any(String), null]);
  });

  it("still refuses a third copy that isn't marked Keep", async () => {
    const res = await post({ matches: [myMatch(), myMatch({ keep: true }), myMatch()] });

    expect((await res.json()).duplicates).toEqual([{ index: 2, sameAsIndex: 0 }]);
  });
});

// ---------------------------------------------------------------------------
// Void, Keep, and the stored fingerprint
// ---------------------------------------------------------------------------

describe("Void Matches", () => {
  it("asks only for non-Void Matches", async () => {
    await one();

    expect(lookupWhere().voidedAt).toBeNull();
  });

  it("never matches a Void Match", async () => {
    jest.mocked(prisma.match.findMany).mockResolvedValue([earlierMatch({ voidedAt: new Date() })] as never);

    expect((await one()).status).toBe(201);
  });
});

describe("Keep", () => {
  it("skips the duplicate check and stores no fingerprint", async () => {
    jest.mocked(prisma.match.findMany).mockResolvedValue([earlierMatch()] as never);

    const res = await one({ keep: true });

    expect(res.status).toBe(201);
    expect(prisma.match.findMany).not.toHaveBeenCalled();
    expect(tx.match.create.mock.calls[0][0].data.fingerprint).toBeNull();
  });
});

describe("the stored fingerprint", () => {
  it("uses the Club Day, not the UTC date", async () => {
    at("2026-04-01T01:30:00.000Z"); // 9:30 pm Mar 31 in New York

    const res = await one();

    expect(res.status).toBe(201);
    expect(tx.match.create.mock.calls[0][0].data.fingerprint).toBe("p1,p2;p3,p4;2026-03-31;11-9");
  });

  it("answers 409 with the earlier Match when a simultaneous save took the fingerprint first", async () => {
    jest.mocked(prisma.$transaction).mockRejectedValue({ code: "P2002", meta: { target: ["fingerprint"] } });
    jest.mocked(prisma.match.findFirst).mockResolvedValue({
      ...earlierMatch({ id: "raced-match" }),
      fingerprint: "p1,p2;p3,p4;2026-03-31;11-9",
    } as never);

    const res = await one();
    const body = await res.json();

    expect(res.status).toBe(409);
    expect(body).toMatchObject({
      error: "duplicate_match",
      duplicates: [{ index: 0, existing: { id: "raced-match", recordedBy: "Gray", recordedByYou: false } }],
    });
  });
});
