/**
 * POST /api/matches records a batch of Matches (#32): permission per Match,
 * validation, new Players from confirmed names, one transaction, dates in
 * batch order, and the high-volume flag.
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
jest.mock("@/lib/services/recompute", () => ({ runRecompute: jest.fn() }));
jest.mock("@/lib/rate-limit", () => ({
  redis: {
    incr: jest.fn(),
    expire: jest.fn().mockResolvedValue(null),
    exists: jest.fn().mockResolvedValue(0),
    set: jest.fn().mockResolvedValue(null),
  },
  counterKey: (key: string) => `local:${key}`,
  matchEntryLimiterUser: { limit: jest.fn(), getRemaining: jest.fn() },
  matchEntryLimiterTrusted: { limit: jest.fn(), getRemaining: jest.fn() },
}));
jest.mock("@/lib/email", () => ({ sendFlagNotification: jest.fn() }));
// The New Player rule has its own tests (lib/services/preview-mode.test.ts).
jest.mock("@/lib/services/preview-mode", () => ({ getNewPlayerState: jest.fn() }));
jest.mock("@/lib/db", () => ({
  prisma: {
    user: { findUnique: jest.fn(), findMany: jest.fn() },
    player: { findMany: jest.fn(), findFirst: jest.fn() },
    match: { findMany: jest.fn(), findFirst: jest.fn(), update: jest.fn(), count: jest.fn().mockResolvedValue(0) },
    event: { findUnique: jest.fn().mockResolvedValue(null) },
    club: { findUnique: jest.fn(), count: jest.fn() },
    clubMember: { findMany: jest.fn(), findFirst: jest.fn() },
    // The Guest limit's Undos (#149): none.
    auditEvent: { findMany: jest.fn().mockResolvedValue([]) },
    $transaction: jest.fn(),
  },
}));

// ---------------------------------------------------------------------------
// Imports after mocks
// ---------------------------------------------------------------------------

import { after } from "next/server";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { matchEntryLimiterTrusted, matchEntryLimiterUser, redis } from "@/lib/rate-limit";
import { sendFlagNotification } from "@/lib/email";
import { getNewPlayerState } from "@/lib/services/preview-mode";
import { fakeEvents } from "@/lib/services/fake-events";
import { clubRoleTable, type HeldRole } from "@/lib/testing/club-role-table";
import { POST } from "./route";
import {
  ME,
  ME_USER,
  PARTNER,
  OPP1,
  OPP2,
  OTHER1,
  OTHER2,
  OUTSIDER,
  KNOWN_PLAYERS,
  at,
  batchRequest,
  fakeTx,
  id,
  myMatch,
} from "./test-fixtures";

let tx: ReturnType<typeof fakeTx>;
let events: ReturnType<typeof fakeEvents>;
let anomalyCount: number;

/** The Recorder's roles (#77): Admin or Scorekeeper of the Founders Club, as signIn says. */
let roles: HeldRole[];
/** The Recorder's open Club (#78): null for the Founders Club. */
let openClubId: string | null;
/** The Clubs the Recorder's Player is a Member of. */
let memberOf: string[];
/** The Recorder's own Club limit, set by the Vector Team (#83); null for the usual one. */
let clubLimit: number | null;
const withClubLimit = (n: number | null) => void (clubLimit = n);

function signIn(
  role: "user" | "admin",
  player: typeof ME | null = ME,
  scorekeeperSince: Date | null = null,
  guestSince: Date | null = null,
) {
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: ME_USER, role } } as never);
  roles = [
    ...(role === "admin" ? [{ userId: ME_USER, role: "admin" as const }] : []),
    ...(scorekeeperSince ? [{ userId: ME_USER, role: "scorekeeper" as const }] : []),
  ];
  Object.assign(prisma, { clubRole: clubRoleTable(roles) });
  jest.mocked(prisma.user.findUnique).mockImplementation((async (args: { include?: unknown; select?: { openClubId?: true } }) =>
    args.include
      ? { id: ME_USER, displayName: "Avery", emailVerifiedAt: null, player, scorekeeperSince, guestSince, clubLimit }
      : args.select?.openClubId
        ? {
            openClubId,
            vectorTeamSince: null,
            player: { deletedAt: null, clubMemberships: memberOf.map((clubId) => ({ clubId })) },
            clubRoles: await prisma.clubRole.findMany({ where: { userId: ME_USER } }),
          }
        : { handle: "avery", displayName: "Avery" }) as never);
}

let sameName: object[] = [];
/** Clubs every fixture Player but Glenn is also a Member of, beyond the Founders Club. */
let everyoneAlsoIn: string[] = [];

beforeEach(() => {
  jest.clearAllMocks();
  at("2026-03-31T16:00:00.000Z");
  jest.mocked(getNewPlayerState).mockResolvedValue({
    isNew: false,
    hasPlayer: true,
    playerId: ME.id,
    matchCount: 20,
    matchesToRating: 0,
    displayName: ME.displayName,
  });
  openClubId = null;
  memberOf = ["founders-club"];
  clubLimit = null;
  signIn("user");
  sameName = [];
  everyoneAlsoIn = [];
  // Players asked for by id, with their Clubs, or the open Club's Unclaimed Players with a typed name.
  const withClubs = (p: (typeof KNOWN_PLAYERS)[number]) =>
    p === OUTSIDER ? p : { ...p, clubMemberships: [...p.clubMemberships, ...everyoneAlsoIn.map((clubId) => ({ clubId }))] };
  jest.mocked(prisma.player.findMany).mockImplementation((async (args: { where: { id?: { in: string[] } } }) =>
    args.where.id ? KNOWN_PLAYERS.filter((p) => args.where.id!.in.includes(p.id)).map(withClubs) : sameName) as never);
  // The Recorder's own Player, for the open Club's lookup; no other Player has a typed name.
  jest.mocked(prisma.player.findFirst).mockImplementation((async (args: { where: { userId?: string } }) =>
    args.where.userId === ME_USER ? { id: ME.id } : null) as never);
  jest.mocked(prisma.clubMember.findMany).mockImplementation((async () => memberOf.map((clubId) => ({ clubId }))) as never);
  // Nobody in the Matches has left the open Club (#85).
  jest.mocked(prisma.clubMember.findFirst).mockResolvedValue(null);
  jest.mocked(prisma.match.findMany).mockResolvedValue([] as never);
  events = fakeEvents();
  jest.mocked(prisma.event.findUnique).mockImplementation(events.table.findUnique as never);
  tx = fakeTx(events);
  jest.mocked(prisma.$transaction).mockImplementation((async (fn: (t: unknown) => unknown) => fn(tx)) as never);
  for (const limiter of [matchEntryLimiterUser, matchEntryLimiterTrusted]) {
    jest.mocked(limiter.limit).mockResolvedValue({ success: true, reset: 0 } as never);
    jest.mocked(limiter.getRemaining).mockResolvedValue({ remaining: 20, limit: 20, reset: 0 });
  }
  jest.mocked(prisma.club.findUnique).mockImplementation((async (args: { where: { id: string } }) =>
    args.where.id === "club-harbour"
      ? { name: "Harbour Lane", timeZone: "Asia/Tokyo" }
      : { name: "Founders Club", timeZone: "America/New_York" }) as never);
  jest.mocked(prisma.match.count).mockResolvedValue(0);
  jest.mocked(prisma.club.count).mockResolvedValue(0); // Clubs the Recorder started (#83)
  anomalyCount = 0;
  jest.mocked(redis.incr).mockImplementation((async () => ++anomalyCount) as never);
});

afterEach(() => {
  jest.useRealTimers();
});

/** Not an Admin, but allowed to record Matches they didn't play in. */
const signInScorekeeper = (player: typeof ME | null = ME) => signIn("user", player, new Date("2026-03-01T12:00:00.000Z"));

const post = (body: unknown) => POST(batchRequest(body));

// ---------------------------------------------------------------------------
// Saving
// ---------------------------------------------------------------------------

describe("saving a batch", () => {
  it("saves every Match and answers 201 with each one's id and correction window", async () => {
    const res = await post({
      event: "Tuesday Ladder",
      matches: [myMatch(), myMatch({ team2: [id(OTHER1.id), id(OTHER2.id)] })],
    });

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.matches.map((m: { id: string }) => m.id)).toEqual(["m0", "m1"]);
    expect(body.matches[0].editExpiresAt).toBe("2026-04-01T04:00:00.000Z");
    expect(tx.match.create).toHaveBeenCalledTimes(2);
    expect(tx.match.create.mock.calls[0][0].data).toMatchObject({
      enteredByUserId: ME_USER,
      tag: "Tuesday Ladder",
      dataSource: "manual",
    });
  });

  it("puts everyone recorded on the Event's Roster as recorded, new Players included, skipping who's there", async () => {
    await post({
      event: "tuesday ladder",
      matches: [myMatch(), myMatch({ team2: [id(OTHER1.id), { name: "Harper", confirmed: true }] })],
    });

    const eventId = events.rows[0].id;
    const entry = (playerId: string) => ({ eventId, playerId, addedByUserId: ME_USER, source: "recorded" });
    expect(tx.rosterEntry.createMany).toHaveBeenCalledTimes(1);
    expect(tx.rosterEntry.createMany).toHaveBeenCalledWith({
      data: [ME.id, PARTNER.id, OPP1.id, OPP2.id, OTHER1.id, "new-0"].map(entry),
      skipDuplicates: true,
    });
  });

  it("touches no Roster for No Event", async () => {
    await post({ matches: [myMatch()] });
    expect(tx.rosterEntry.createMany).not.toHaveBeenCalled();
  });

  it("answers with the Event's Matches recorded this Club Day, for the Saved screen", async () => {
    jest.mocked(prisma.match.count).mockResolvedValue(4);

    const body = await (await post({ event: "Tuesday Ladder", matches: [myMatch()] })).json();

    expect(body.eventMatchesToday).toBe(4);
    expect(prisma.match.count).toHaveBeenCalledWith({
      where: {
        clubId: "founders-club",
        tag: "Tuesday Ladder",
        voidedAt: null,
        matchDate: { gte: new Date("2026-03-31T04:00:00.000Z") }, // midnight, New York
      },
    });
  });

  it("answers with no count for No Event, or when counting fails", async () => {
    expect((await (await post({ matches: [myMatch()] })).json()).eventMatchesToday).toBeNull();
    expect(prisma.match.count).not.toHaveBeenCalled();

    jest.mocked(prisma.match.count).mockRejectedValue(new Error("db down"));
    const quiet = jest.spyOn(console, "error").mockImplementation(() => {});
    const res = await post({ event: "Tuesday Ladder", matches: [myMatch()] });
    quiet.mockRestore();
    expect(res.status).toBe(201);
    expect((await res.json()).eventMatchesToday).toBeNull();
  });

  it("saves Teams and the one Game's scores", async () => {
    await post({ matches: [myMatch()] });

    expect(tx.matchParticipant.createMany.mock.calls[0][0].data).toEqual([
      { matchId: "m0", playerId: ME.id, team: 1 },
      { matchId: "m0", playerId: PARTNER.id, team: 1 },
      { matchId: "m0", playerId: OPP1.id, team: 2 },
      { matchId: "m0", playerId: OPP2.id, team: 2 },
    ]);
    expect(tx.game.createMany.mock.calls[0][0].data).toEqual([
      { matchId: "m0", gameOrder: 1, team1Score: 11, team2Score: 9 },
    ]);
  });

  it("dates the Matches at the time received, one millisecond apart in batch order", async () => {
    await post({
      matches: [myMatch(), myMatch({ team2: [id(OTHER1.id), id(OTHER2.id)] }), myMatch({ score: { team1: 4, team2: 11 } })],
    });

    expect(tx.match.create.mock.calls.map((c) => c[0].data.matchDate.toISOString())).toEqual([
      "2026-03-31T16:00:00.000Z",
      "2026-03-31T16:00:00.001Z",
      "2026-03-31T16:00:00.002Z",
    ]);
  });

  it("ignores a date sent by the client", async () => {
    await post({ matches: [{ ...myMatch(), matchDate: "2020-01-01T00:00:00.000Z" }] });

    expect(tx.match.create.mock.calls[0][0].data.matchDate.toISOString()).toBe("2026-03-31T16:00:00.000Z");
  });

  it("schedules exactly one recalculation, after the response, from the earliest date", async () => {
    const { runRecompute } = jest.requireMock("@/lib/services/recompute");
    const tasks: Array<() => Promise<unknown>> = [];
    jest.mocked(after).mockImplementation((task) => void tasks.push(task as () => Promise<unknown>));
    runRecompute.mockResolvedValue({ ratingsDeferred: false });

    const res = await post({
      matches: [myMatch(), myMatch({ team2: [id(OTHER1.id), id(OTHER2.id)] })],
    });

    expect(res.status).toBe(201);
    expect(runRecompute).not.toHaveBeenCalled();
    for (const task of tasks) await task();
    expect(runRecompute).toHaveBeenCalledTimes(1);
    expect(runRecompute).toHaveBeenCalledWith("admin", "auto: new match", new Date("2026-03-31T16:00:00.000Z"));
  });
});

// ---------------------------------------------------------------------------
// The Event
// ---------------------------------------------------------------------------

describe("the Event", () => {
  it("is created when a Match first uses it, by the Recorder, and not again", async () => {
    const first = await post({ event: "Tuesday  Ladder", matches: [myMatch(), myMatch({ score: { team1: 3, team2: 11 } })] });
    await post({ event: "Tuesday Ladder", matches: [myMatch()] });

    expect((await first.json()).event).toBe("Tuesday Ladder");
    expect(events.rows).toEqual([
      { id: "event-0", name: "Tuesday Ladder", nameKey: "tuesday ladder", createdByUserId: ME_USER, clubId: "founders-club" },
    ]);
    expect(tx.event.createMany).toHaveBeenCalledTimes(1);
  });

  it("is the existing one for a Tag in other case or spacing, saved and answered under its name", async () => {
    events.rows.push({ id: "e1", name: "Tuesday Ladder", nameKey: "tuesday ladder", createdByUserId: "user-other" });

    const body = await (await post({ event: " TUESDAY   ladder", matches: [myMatch()] })).json();

    expect(body.event).toBe("Tuesday Ladder");
    expect(tx.match.create.mock.calls[0][0].data.tag).toBe("Tuesday Ladder");
    expect(jest.mocked(prisma.match.count).mock.calls.at(-1)![0]!.where!.tag).toBe("Tuesday Ladder");
    expect(events.rows).toHaveLength(1);
  });

  it("takes the first spelling when someone else creates it at the same moment", async () => {
    tx.event.createMany.mockImplementationOnce(async () => {
      events.rows.push({ id: "e1", name: "TUESDAY Ladder", nameKey: "tuesday ladder", createdByUserId: "user-other" });
      return { count: 0 };
    });

    await post({ event: "Tuesday Ladder", matches: [myMatch()] });

    expect(tx.match.create.mock.calls[0][0].data.tag).toBe("TUESDAY Ladder");
  });

  it("refuses a name another Club's Event has, saving nothing (#81)", async () => {
    events.rows.push({ id: "e1", name: "Harbour Cup", nameKey: "harbour cup", createdByUserId: "user-other", clubId: "club-harbour" });

    const res = await post({ event: "harbour  cup", matches: [myMatch()] });

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "tag_taken", message: "Another Club already has an Event called “harbour cup”. Tap the Event at the top to choose another name." });
    expect(tx.match.create).not.toHaveBeenCalled();
  });

  it("isn't created for No Event or a refused batch", async () => {
    const none = await post({ matches: [myMatch()] });
    await post({ event: "Tuesday Ladder", matches: [myMatch({ score: { team1: 9, team2: 9 } })] });

    expect((await none.json()).event).toBeNull();
    expect(events.rows).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Permission
// ---------------------------------------------------------------------------

describe("permission", () => {
  it("refuses the whole batch when a Player records a Match they didn't play in, naming it", async () => {
    const res = await post({
      matches: [myMatch(), { ...myMatch(), team1: [id(OTHER1.id), id(OTHER2.id)] }],
    });

    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: "not_your_match", matches: [1] });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("counts the Recorder's own Player given by id", async () => {
    const res = await post({ matches: [myMatch({ team1: [id(ME.id), id(PARTNER.id)] })] });

    expect(res.status).toBe(201);
  });

  it("lets an Admin record a Match they didn't play in", async () => {
    signIn("admin");

    const res = await post({ matches: [{ ...myMatch(), team1: [id(OTHER1.id), id(OTHER2.id)] }] });

    expect(res.status).toBe(201);
  });

  it("lets a Scorekeeper record a Match they didn't play in, even with no Player of their own", async () => {
    for (const player of [ME, null]) {
      signInScorekeeper(player);
      const res = await post({ matches: [{ ...myMatch(), team1: [id(OTHER1.id), id(OTHER2.id)] }] });
      expect(res.status).toBe(201);
    }
    expect(tx.player.create).not.toHaveBeenCalled();
  });

  it("refuses an Admin or Scorekeeper of another Club a Match they didn't play in (#77)", async () => {
    for (const role of ["admin", "scorekeeper"] as const) {
      roles.splice(0, roles.length, { userId: ME_USER, role, clubId: "club-riverside" });
      const res = await post({ matches: [{ ...myMatch(), team1: [id(OTHER1.id), id(OTHER2.id)] }] });
      expect(res.status).toBe(403);
    }
  });

  it("doesn't read the account-wide columns: marked admin and Scorekeeper there but holding no Club role is refused (#77)", async () => {
    signIn("admin", ME, new Date("2026-03-01T12:00:00.000Z"));
    roles.splice(0, roles.length);

    const res = await post({ matches: [{ ...myMatch(), team1: [id(OTHER1.id), id(OTHER2.id)] }] });

    expect(res.status).toBe(403);
  });

  it("ignores an adminMode flag from the client", async () => {
    const res = await post({ adminMode: true, matches: [{ ...myMatch(), team1: [id(OTHER1.id), id(OTHER2.id)] }] });

    expect(res.status).toBe(403);
  });

  it("creates the Recorder's Player on their first Match", async () => {
    signIn("user", null);

    const res = await post({ matches: [myMatch()] });

    expect(res.status).toBe(201);
    expect(tx.player.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ userId: ME_USER, displayName: "Avery", claimed: true }),
    });
    expect(tx.matchParticipant.createMany.mock.calls[0][0].data[0]).toEqual({ matchId: "m0", playerId: "new-0", team: 1 });
  });
});

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

describe("validation", () => {
  async function problemsFor(matches: unknown[]) {
    const res = await post({ matches });
    expect(res.status).toBe(422);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    return (await res.json()).problems;
  }

  it("refuses a 3-Player Match", async () => {
    expect(await problemsFor([myMatch({ team2: [id(OPP1.id), id(PARTNER.id)] })])).toEqual([
      { index: 0, problem: "players_not_distinct" },
    ]);
  });

  it("refuses the same new name twice in one Match", async () => {
    expect(
      await problemsFor([
        myMatch({ team2: [{ name: "Harper", confirmed: true }, { name: " harper ", confirmed: true }] }),
      ]),
    ).toEqual([{ index: 0, problem: "players_not_distinct" }]);
  });

  it("refuses a tied score", async () => {
    expect(await problemsFor([myMatch({ score: { team1: 9, team2: 9 } })])).toEqual([
      { index: 0, problem: "tied_score" },
    ]);
  });

  it.each([
    ["a negative score", { team1: -1, team2: 11 }],
    ["a fraction", { team1: 10.5, team2: 11 }],
    ["text", { team1: "11", team2: 9 }],
  ])("refuses %s", async (_label, score) => {
    expect(await problemsFor([myMatch({ score: score as never })])).toEqual([
      { index: 0, problem: "invalid_score" },
    ]);
  });

  it("accepts a score of 0", async () => {
    const res = await post({ matches: [myMatch({ score: { team1: 11, team2: 0 } })] });

    expect(res.status).toBe(201);
  });

  it("refuses an unconfirmed new name", async () => {
    expect(await problemsFor([myMatch({ team2: [id(OPP1.id), { name: "Harper" }] })])).toEqual([
      { index: 0, problem: "unconfirmed_new_name" },
    ]);
  });

  it("refuses a Player id that doesn't exist", async () => {
    expect(await problemsFor([myMatch({ team2: [id(OPP1.id), id("no-such-player")] })])).toEqual([
      { index: 0, problem: "player_not_found" },
    ]);
  });

  it("refuses a Player of another Club sent by id, and makes them no Member", async () => {
    expect(await problemsFor([myMatch({ team2: [id(OPP1.id), id(OUTSIDER.id)] })])).toEqual([
      { index: 0, problem: "player_not_found" },
    ]);
    expect(tx.clubMember.createMany).not.toHaveBeenCalled();
  });

  it("takes a Player of this Club sent by id, though they're a Member of another Club too", async () => {
    const both = { ...OUTSIDER, id: "p8", clubMemberships: [{ clubId: "club-harbour" }, { clubId: "founders-club" }] };
    jest.mocked(prisma.player.findMany).mockImplementation((async (args: { where: { id?: { in: string[] } } }) =>
      args.where.id ? [...KNOWN_PLAYERS, both].filter((p) => args.where.id!.in.includes(p.id)) : []) as never);

    const res = await post({ matches: [myMatch({ team2: [id(OPP1.id), id(both.id)] })] });

    expect(res.status).toBe(201);
  });

  it("saves nothing when one Match of several is invalid, naming it", async () => {
    expect(
      await problemsFor([myMatch(), myMatch({ score: { team1: 11, team2: 11 } }), myMatch({ team2: [id(OTHER1.id), id(OTHER2.id)] })]),
    ).toEqual([{ index: 1, problem: "tied_score" }]);
  });

  it.each([
    ["no Matches", { matches: [] }],
    ["a Team of one", { matches: [{ ...myMatch(), team1: [{ me: true }] }] }],
    ["a slot of no known kind", { matches: [{ ...myMatch(), team2: [id(OPP1.id), { who: "x" }] }] }],
  ])("answers 400 for %s", async (_label, body) => {
    const res = await post(body);

    expect(res.status).toBe(400);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("answers 400 for a body that isn't JSON", async () => {
    const res = await POST(batchRequest("not json"));

    expect(res.status).toBe(400);
  });
});

// ---------------------------------------------------------------------------
// New Players
// ---------------------------------------------------------------------------

describe("new names", () => {
  it("creates one new Player per distinct confirmed name in the batch", async () => {
    const res = await post({
      matches: [
        myMatch({ team2: [{ name: "Harper", confirmed: true }, id(OPP2.id)] }),
        myMatch({ team2: [{ name: "  HARPER ", confirmed: true }, { name: "Indigo", confirmed: true }] }),
      ],
    });

    expect(res.status).toBe(201);
    expect(tx.player.create).toHaveBeenCalledTimes(2);
    expect(tx.player.create.mock.calls.map((c) => c[0].data.displayName)).toEqual(["Harper", "Indigo"]);
    const team2Of = (call: number) =>
      tx.matchParticipant.createMany.mock.calls[call][0].data.filter((p: { team: number }) => p.team === 2);
    expect(team2Of(0)[0].playerId).toBe("new-0");
    expect(team2Of(1).map((p: { playerId: string }) => p.playerId)).toEqual(["new-0", "new-1"]);
  });

  it("creates new Players, and the Recorder's own first Player, as Members of the Founders Club (#58)", async () => {
    signIn("user", null);
    await post({ matches: [myMatch({ team2: [{ name: "Harper", confirmed: true }, id(OPP2.id)] })] });

    expect(tx.player.create).toHaveBeenCalledTimes(2);
    for (const [{ data }] of tx.player.create.mock.calls) {
      expect(data.clubMemberships).toEqual({ create: { clubId: "founders-club" } });
    }
  });

  it("reuses the open Club's one Unclaimed Player with the same name, ignoring case (#80)", async () => {
    sameName = [{ ...OTHER1, displayName: "Emery" }];

    const res = await post({ matches: [myMatch({ team2: [id(OPP1.id), { name: "emery", confirmed: true }] })] });

    expect(res.status).toBe(201);
    expect(tx.player.create).not.toHaveBeenCalled();
    expect(prisma.player.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          displayName: { equals: "emery", mode: "insensitive" },
          userId: null,
          claimed: false,
          deletedAt: null,
          clubMemberships: { some: { clubId: "founders-club", leftAt: null } },
        },
      }),
    );
    expect(tx.matchParticipant.createMany.mock.calls[0][0].data[3].playerId).toBe(OTHER1.id);
  });

  it("asks which one when two of the open Club's Unclaimed Players have the name, and saves nothing (#80)", async () => {
    sameName = [
      { ...OTHER1, displayName: "Emery" },
      { ...OTHER2, displayName: "emery" },
    ];

    const res = await post({ matches: [myMatch({ team2: [id(OPP1.id), { name: "emery", confirmed: true }] })] });

    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({
      error: "invalid_matches",
      message: "Which Emery? More than one Player in this Club has that name: choose one",
      problems: [{ index: 0, problem: "which_player", name: "Emery" }],
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("creates nothing when the batch is refused", async () => {
    const res = await post({
      matches: [myMatch({ team2: [{ name: "Harper", confirmed: true }, id(OPP2.id)] }), myMatch({ score: { team1: 3, team2: 3 } })],
    });

    expect(res.status).toBe(422);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe("new Unclaimed Players in the reply, for their Invites (#69)", () => {
  it("names each one the batch created, once, without the Recorder's own first Player", async () => {
    signIn("user", null);
    const res = await post({
      matches: [
        myMatch({ team2: [{ name: "Harper", confirmed: true }, id(OPP2.id)] }),
        myMatch({ team2: [{ name: "harper", confirmed: true }, { name: "Indigo", confirmed: true }] }),
      ],
    });

    const body = await res.json();
    expect(body.newPlayers).toEqual([
      { id: "new-1", displayName: "Harper" },
      { id: "new-2", displayName: "Indigo" },
    ]);
  });

  it("is empty when everyone was already a Player", async () => {
    const body = await (await post({ matches: [myMatch()] })).json();
    expect(body.newPlayers).toEqual([]);
  });

  it("is empty for a Guest, who can't create Invites", async () => {
    signIn("user", ME, null, new Date("2026-03-30T12:00:00.000Z"));
    const res = await post({ matches: [myMatch({ team2: [{ name: "Harper", confirmed: true }, id(OPP2.id)] })] });

    expect(res.status).toBe(201);
    expect((await res.json()).newPlayers).toEqual([]);
  });
});

describe("the Recorder's Matches left to a Rating, for the slides (#102)", () => {
  const state = (matchesToRating: number) => ({
    isNew: matchesToRating > 0,
    hasPlayer: true,
    playerId: ME.id,
    matchCount: 5 - matchesToRating,
    matchesToRating,
    displayName: ME.displayName,
  });

  it("answers how many Matches the Recorder has left, counted after the save", async () => {
    jest.mocked(getNewPlayerState).mockImplementation(async () => {
      // Read once the Matches are saved.
      expect(tx.match.create).toHaveBeenCalled();
      return state(4);
    });
    const body = await (await post({ matches: [myMatch()] })).json();
    expect(getNewPlayerState).toHaveBeenCalledWith(ME_USER);
    expect(body.matchesToRating).toBe(4);
    // Their one Match is this one.
    expect(body.recorderFirstMatch).toBe(true);
  });

  it("says it isn't the Recorder's first Match when they had others", async () => {
    jest.mocked(getNewPlayerState).mockResolvedValue(state(2));
    const body = await (await post({ matches: [myMatch()] })).json();
    expect(body.matchesToRating).toBe(2);
    expect(body.recorderFirstMatch).toBe(false);
  });

  it("answers 0 when the Recorder didn't play in the Matches, without looking", async () => {
    signIn("admin");
    jest.mocked(getNewPlayerState).mockResolvedValue(state(5));
    const res = await post({ matches: [myMatch({ team1: [id(OTHER1.id), id(PARTNER.id)] })] });
    expect(res.status).toBe(201);
    expect((await res.json()).matchesToRating).toBe(0);
    expect(getNewPlayerState).not.toHaveBeenCalled();
  });

  it("answers 0, and the save stands, when the lookup fails", async () => {
    jest.mocked(getNewPlayerState).mockRejectedValue(new Error("down"));
    jest.spyOn(console, "error").mockImplementation(() => {});
    const res = await post({ matches: [myMatch()] });
    expect(res.status).toBe(201);
    expect((await res.json()).matchesToRating).toBe(0);
  });

  it("answers 0 once the Recorder has a Rating", async () => {
    jest.mocked(getNewPlayerState).mockResolvedValue(state(0));
    const body = await (await post({ matches: [myMatch()] })).json();
    expect(body.matchesToRating).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// High-volume flag
// ---------------------------------------------------------------------------

describe("the high-volume flag", () => {
  it("flags each Match past the tenth in an hour, and tells the Club's Admins once", async () => {
    anomalyCount = 9;
    roles.push({ userId: "u-admin", role: "admin" });

    const res = await post({
      matches: [myMatch(), myMatch({ team2: [id(OTHER1.id), id(OTHER2.id)] }), myMatch({ score: { team1: 2, team2: 11 } })],
    });

    expect(res.status).toBe(201);
    const flagged = jest.mocked(prisma.match.update).mock.calls.map((c) => c[0].where.id);
    expect(flagged).toEqual(["m1", "m2"]);
    expect(prisma.match.update).toHaveBeenCalledWith({
      where: { id: "m1" },
      data: { flaggedAt: expect.any(Date), flagReason: "anomaly:high_volume" },
    });
    expect(sendFlagNotification).toHaveBeenCalledTimes(1);
    expect(jest.mocked(sendFlagNotification).mock.calls[0]![0].adminEmails).toEqual(["u-admin@example.test"]);
  });

  it.each([
    ["Admins", () => signIn("admin")],
    ["Scorekeepers", () => signInScorekeeper()],
  ])("skips %s", async (_who, signInAs) => {
    signInAs();
    anomalyCount = 50;

    await post({ matches: [myMatch()] });

    expect(redis.incr).not.toHaveBeenCalled();
    expect(prisma.match.update).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// The hourly limit
// ---------------------------------------------------------------------------

describe("the hourly limit on saves", () => {
  const reset = new Date("2026-03-31T16:12:30.000Z").getTime();
  const left = (remaining: number) => ({ remaining, limit: 20, reset });
  const threeMatches = () => ({
    matches: [myMatch(), myMatch({ team2: [id(OTHER1.id), id(OTHER2.id)] }), myMatch({ score: { team1: 4, team2: 11 } })],
  });

  it("counts every Match saved, not every save", async () => {
    expect((await post(threeMatches())).status).toBe(201);
    expect(matchEntryLimiterUser.limit).toHaveBeenCalledWith(ME_USER, { rate: 3 });
  });

  it("stops a Player who saved too often, saying when to try again", async () => {
    jest.mocked(matchEntryLimiterUser.getRemaining).mockResolvedValue(left(0));

    const res = await post({ matches: [myMatch()] });

    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("750");
    expect((await res.json()).message).toBe(
      "You've recorded a lot of Matches this hour. Please try again in 13 minutes.",
    );
    expect(matchEntryLimiterUser.limit).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("refuses Matches beyond what's left, without using any of it up", async () => {
    jest.mocked(matchEntryLimiterUser.getRemaining).mockResolvedValue(left(2));

    const res = await post(threeMatches());

    expect(res.status).toBe(429);
    expect((await res.json()).message).toBe(
      "These 3 Matches are more than the 2 you can still record this hour. Please try again in 13 minutes.",
    );
    expect(matchEntryLimiterUser.limit).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("says so when there are more Matches than an hour allows", async () => {
    jest.mocked(matchEntryLimiterUser.getRemaining).mockResolvedValue({ remaining: 2, limit: 2, reset });

    const res = await post(threeMatches());

    expect(res.status).toBe(429);
    expect((await res.json()).message).toBe("You can record at most 2 Matches an hour, and this is 3.");
  });

  it("stops a save that the limiter refuses at the last moment", async () => {
    jest.mocked(matchEntryLimiterUser.limit).mockResolvedValue({ success: false, reset } as never);

    const res = await post({ matches: [myMatch()] });

    expect(res.status).toBe(429);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it.each([
    ["Admins", () => signIn("admin")],
    ["Scorekeepers", () => signInScorekeeper()],
  ])("is far higher for %s", async (_who, signInAs) => {
    signInAs();
    jest.mocked(matchEntryLimiterUser.getRemaining).mockResolvedValue(left(0));

    expect((await post({ matches: [myMatch()] })).status).toBe(201);
    expect(matchEntryLimiterTrusted.limit).toHaveBeenCalledWith(ME_USER, { rate: 1 });
  });

  it("lets everyone save when the limiter is down", async () => {
    jest.mocked(matchEntryLimiterUser.getRemaining).mockRejectedValue(new Error("down"));
    expect((await post({ matches: [myMatch()] })).status).toBe(201);
  });
});

describe("the Guest limit: 3 Matches per Club Day in each Club (#62)", () => {
  /** Matches this Guest recorded in the Club earlier today. */
  let recordedToday: number;
  const signInGuest = () => signIn("user", ME, null, new Date("2026-03-30T12:00:00.000Z"));
  const twoMatches = () => ({ matches: [myMatch(), myMatch({ team2: [id(OTHER1.id), id(OTHER2.id)] })] });

  beforeEach(() => {
    recordedToday = 0;
    // The Guest's own count asks by Recorder; the Event's count for the Saved screen doesn't.
    jest.mocked(prisma.match.count).mockImplementation((async (args: { where: { enteredByUserId?: string } }) =>
      args.where.enteredByUserId === ME_USER ? recordedToday : 0) as never);
    signInGuest();
  });

  it("saves a Guest's 3rd Match of the day", async () => {
    recordedToday = 2;
    expect((await post({ matches: [myMatch()] })).status).toBe(201);
  });

  it("counts the Guest's Matches in this Club since the Club Day began", async () => {
    recordedToday = 2;
    await post({ matches: [myMatch()] });
    expect(prisma.match.count).toHaveBeenCalledWith({
      where: {
        enteredByUserId: ME_USER,
        clubId: "founders-club",
        replacesMatchId: null,
        // 4 am UTC is midnight in New York in March.
        createdAt: { gte: new Date("2026-03-31T04:00:00.000Z") },
      },
    });
  });

  it("refuses the 4th, saving nothing and offering to add an email", async () => {
    recordedToday = 3;
    const res = await post({ matches: [myMatch()] });

    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({
      error: "guest_limit",
      message: "A Guest can record 3 Matches a day, and you've recorded them all today. Add your email to keep going.",
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("refuses a group of 2 after 2 saved, whole, saying how many are left", async () => {
    recordedToday = 2;
    const res = await post(twoMatches());

    expect(res.status).toBe(403);
    expect((await res.json()).message).toBe(
      "You can record 1 more Match today as a Guest, and this is 2. Add your email to keep going.",
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(tx.match.create).not.toHaveBeenCalled();
  });

  it("uses none of the hourly limit when it refuses", async () => {
    recordedToday = 3;
    await post({ matches: [myMatch()] });
    expect(matchEntryLimiterUser.limit).not.toHaveBeenCalled();
  });

  it("still applies the hourly limit on top", async () => {
    jest.mocked(matchEntryLimiterUser.getRemaining).mockResolvedValue({ remaining: 0, limit: 20, reset: 0 });
    expect((await post({ matches: [myMatch()] })).status).toBe(429);
  });

  it("doesn't limit Accounts that aren't Guests", async () => {
    signIn("user");
    recordedToday = 10;
    expect((await post(twoMatches())).status).toBe(201);
    expect(prisma.match.count).not.toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ enteredByUserId: ME_USER }) }),
    );
  });
});

// ---------------------------------------------------------------------------
// The open Club (#78)
// ---------------------------------------------------------------------------

describe("the open Club (#78)", () => {
  /** Avery plays in Harbour Lane, a Club in Tokyo, with the others, and has it open. */
  function openHarbour() {
    memberOf = ["founders-club", "club-harbour"];
    everyoneAlsoIn = ["club-harbour"];
    openClubId = "club-harbour";
  }

  it("saves the Matches into the open Club", async () => {
    openHarbour();
    expect((await post({ matches: [myMatch()] })).status).toBe(201);
    expect(tx.match.create.mock.calls[0][0].data.clubId).toBe("club-harbour");
  });

  it("saves into the Founders Club when no Club was chosen, and starts no Club", async () => {
    await post({ matches: [myMatch()] });
    expect(tx.match.create.mock.calls[0][0].data.clubId).toBe("founders-club");
    expect(tx.club.create).not.toHaveBeenCalled();
  });

  it("saves into the Founders Club when the open Club is one the Recorder has left", async () => {
    openClubId = "club-harbour";
    await post({ matches: [myMatch()] });
    expect(tx.match.create.mock.calls[0][0].data.clubId).toBe("founders-club");
  });

  it("makes everyone in the Matches a Member of the open Club, keeping who already is", async () => {
    openHarbour();
    await post({ matches: [myMatch(), myMatch({ team2: [id(OTHER1.id), id(OTHER2.id)] })] });
    const [{ data, skipDuplicates }] = tx.clubMember.createMany.mock.calls[0];
    expect(skipDuplicates).toBe(true);
    expect(data).toEqual(
      [ME, PARTNER, OPP1, OPP2, OTHER1, OTHER2].map((p) => ({ clubId: "club-harbour", playerId: p.id })),
    );
  });

  it("refuses a Player who left the open Club or was removed, and saves nothing (#85)", async () => {
    openHarbour();
    jest.mocked(prisma.clubMember.findFirst).mockResolvedValue({ playerId: OPP1.id } as never);

    const res = await post({ matches: [myMatch()] });

    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "left_club", message: `${OPP1.displayName} isn't in this Club any more.` });
    expect(prisma.clubMember.findFirst).toHaveBeenCalledWith({
      where: { clubId: "club-harbour", playerId: { in: expect.arrayContaining([OPP1.id, OPP2.id]) }, leftAt: { not: null } },
      select: { playerId: true },
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("creates a new name as an Unclaimed Member of the open Club, and the Recorder's first Player too", async () => {
    // A Scorekeeper there who doesn't play anywhere yet.
    openClubId = "club-harbour";
    memberOf = [];
    everyoneAlsoIn = ["club-harbour"];
    signIn("user", null);
    Object.assign(prisma, { clubRole: clubRoleTable([{ userId: ME_USER, role: "scorekeeper", clubId: "club-harbour" }]) });
    await post({ matches: [myMatch({ team2: [{ name: "Harper", confirmed: true }, id(OPP2.id)] })] });

    expect(tx.player.create).toHaveBeenCalledTimes(2);
    for (const [{ data }] of tx.player.create.mock.calls) {
      expect(data.clubMemberships).toEqual({ create: { clubId: "club-harbour" } });
    }
    expect(tx.match.create.mock.calls[0][0].data.clubId).toBe("club-harbour");
  });

  it("dates the fingerprint by the open Club's day, in its own time zone", async () => {
    openHarbour();
    // 4 pm on Mar 31 in UTC is already Apr 1 in Tokyo.
    await post({ matches: [myMatch()] });
    expect(tx.match.create.mock.calls[0][0].data.fingerprint).toContain(";2026-04-01;");
  });

  it("counts a Guest's limit in the open Club, from its own midnight", async () => {
    openHarbour();
    signIn("user", ME, null, new Date("2026-03-30T12:00:00.000Z"));
    await post({ matches: [myMatch()] });
    expect(prisma.match.count).toHaveBeenCalledWith({
      where: {
        enteredByUserId: ME_USER,
        clubId: "club-harbour",
        replacesMatchId: null,
        // Midnight in Tokyo is 3 pm UTC the day before.
        createdAt: { gte: new Date("2026-03-31T15:00:00.000Z") },
      },
    });
  });
});

// ---------------------------------------------------------------------------
// Starting a Club with the first Match (#83, ADR 0005)
// ---------------------------------------------------------------------------

describe("the first Match of an Account in no Club", () => {
  /** Avery with Jo against Kit and Lee: everyone new, as on a first Match. */
  const FIRST = myMatch({
    team1: [{ me: true }, { name: "Jo", confirmed: true }],
    team2: [
      { name: "Kit", confirmed: true },
      { name: "Lee", confirmed: true },
    ],
  });
  const GUEST_SINCE = new Date("2026-03-30T12:00:00.000Z");

  beforeEach(() => {
    memberOf = [];
  });

  it("starts the Club in the same transaction: named for the Recorder, in the phone's time zone, with them as Admin", async () => {
    const res = await post({ matches: [FIRST], timeZone: "Europe/London" });

    expect(res.status).toBe(201);
    expect((await res.json()).clubStarted).toEqual({ id: "club-new", name: "Avery's games" });
    expect(tx.club.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: { name: "Avery's games", timeZone: "Europe/London", createdByUserId: ME_USER } }),
    );
    expect(tx.clubRole.create).toHaveBeenCalledWith({ data: { clubId: "club-new", userId: ME_USER, role: "admin" } });
    expect(tx.user.update).toHaveBeenCalledWith({ where: { id: ME_USER }, data: { openClubId: "club-new" } });
    expect(tx.match.create.mock.calls[0][0].data.clubId).toBe("club-new");
  });

  it("makes everyone in the Match a Member of it", async () => {
    await post({ matches: [FIRST] });

    expect(tx.clubMember.createMany.mock.calls[0][0].data).toEqual([{ clubId: "club-new", playerId: ME.id }]);
    for (const [{ data }] of tx.player.create.mock.calls) {
      expect(data.clubMemberships).toEqual({ create: { clubId: "club-new" } });
    }
    expect(tx.player.create).toHaveBeenCalledTimes(3);
  });

  it("does the same for a Guest, and for an Account whose first Player it makes", async () => {
    signIn("user", ME, null, GUEST_SINCE);
    expect((await post({ matches: [FIRST] })).status).toBe(201);
    expect(tx.club.create).toHaveBeenCalledTimes(1);

    signIn("user", null);
    expect((await post({ matches: [FIRST] })).status).toBe(201);
    const mine = tx.player.create.mock.calls.find(([{ data }]) => data.userId === ME_USER)![0].data;
    expect(mine.clubMemberships).toEqual({ create: { clubId: "club-new" } });
  });

  it("uses New York's time zone when the phone sends none it knows", async () => {
    await post({ matches: [FIRST], timeZone: "Mars/Olympus" });
    expect(tx.club.create.mock.calls[0][0].data.timeZone).toBe("America/New_York");
  });

  it("starts no Club when the Match is refused", async () => {
    const res = await post({ matches: [{ ...FIRST, score: { team1: 9, team2: 9 } }] });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(tx.club.create).not.toHaveBeenCalled();
  });

  it.each([
    ["a Guest who started 1", GUEST_SINCE, null, 1],
    ["an Account with an email that started 3", null, null, 3],
    ["an Account whose own limit is 4 and started 4", null, 4, 4],
  ])("refuses %s, saving nothing", async (_who, guestSince, clubLimit, started) => {
    signIn("user", ME, null, guestSince);
    withClubLimit(clubLimit);
    jest.mocked(prisma.club.count).mockResolvedValue(started);

    const res = await post({ matches: [FIRST] });

    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("club_limit");
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("refuses, saving nothing, when another save started a Club at the same moment and used the last place", async () => {
    jest.mocked(prisma.club.count).mockResolvedValue(2);
    tx.club.count.mockResolvedValue(3);

    const res = await post({ matches: [FIRST] });

    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("club_limit");
    const lock = tx.$queryRaw.mock.calls[0]![0] as unknown as string[];
    expect(lock.join("?")).toBe('SELECT id FROM "User" WHERE id = ? FOR UPDATE');
    expect(tx.club.create).not.toHaveBeenCalled();
    expect(tx.match.create).not.toHaveBeenCalled();
  });

  it("lets the Vector Team raise an Account's limit", async () => {
    withClubLimit(5);
    jest.mocked(prisma.club.count).mockResolvedValue(3);
    expect((await post({ matches: [FIRST] })).status).toBe(201);
    expect(prisma.club.count).toHaveBeenCalledWith({ where: { createdByUserId: ME_USER, deletedAt: null, mergedIntoId: null } });
  });
});
