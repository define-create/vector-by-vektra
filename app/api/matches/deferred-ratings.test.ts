/**
 * POST /api/matches answers as soon as the Match is saved. The Rating
 * recalculation runs after the response, through Next's after() (#29).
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
jest.mock("@/lib/services/recompute", () => ({ runRecompute: jest.fn() }));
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

import { after } from "next/server";
import { revalidateTag } from "next/cache";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { runRecompute } from "@/lib/services/recompute";
import { POST } from "./route";

// ---------------------------------------------------------------------------
// Fixtures (made-up names)
// ---------------------------------------------------------------------------

const USER_ID = "user-1";
const ME = { id: "p1", displayName: "Avery", userId: USER_ID, claimed: true };
const PARTNER = { id: "p2", displayName: "Blake", userId: null, claimed: false };
const OPP1 = { id: "p3", displayName: "Casey", userId: "user-3", claimed: true };
const OPP2 = { id: "p4", displayName: "Drew", userId: null, claimed: false };

const MATCH_DATE = "2026-03-31T12:00:00.000Z";
const MATCH_BODY = {
  matchDate: MATCH_DATE,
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

/** The tasks the route handed to after(), run once the response is sent. */
let afterTasks: Array<() => unknown>;

async function runAfterTasks() {
  for (const task of afterTasks) await task();
}

beforeEach(() => {
  jest.clearAllMocks();
  afterTasks = [];
  jest.mocked(after).mockImplementation((task) => {
    afterTasks.push(task as () => unknown);
  });
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: USER_ID, role: "user" } } as never);
  jest.mocked(prisma.user.findUnique).mockResolvedValue({ id: USER_ID, player: ME } as never);
  jest.mocked(prisma.player.findUnique)
    .mockResolvedValueOnce(PARTNER as never)
    .mockResolvedValueOnce(OPP1 as never)
    .mockResolvedValueOnce(OPP2 as never);
  jest.mocked(prisma.match.findMany).mockResolvedValue([] as never);
  jest.mocked(prisma.match.findFirst).mockResolvedValue(null);
  jest.mocked(prisma.$transaction).mockImplementation(async (fn: unknown) => {
    const tx = {
      match: {
        create: jest.fn().mockResolvedValue({
          id: "new-match",
          matchDate: new Date(MATCH_DATE),
          createdAt: new Date(),
        }),
      },
      matchParticipant: { createMany: jest.fn() },
      game: { createMany: jest.fn() },
    };
    return (fn as (tx: unknown) => unknown)(tx);
  });
  jest.mocked(runRecompute).mockResolvedValue({
    runId: "run-1",
    matchesReplayed: 1,
    snapshotsWritten: 4,
    playersUpdated: 4,
  });
});

describe("POST /api/matches: Ratings recalculate after the response", () => {
  it("answers 201 before any recalculation runs", async () => {
    const res = await POST(makeRequest(MATCH_BODY));

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.match.id).toBe("new-match");
    expect(runRecompute).not.toHaveBeenCalled();
  });

  it("schedules exactly one recalculation, from the Match's date", async () => {
    await POST(makeRequest(MATCH_BODY));

    expect(after).toHaveBeenCalledTimes(1);
    await runAfterTasks();
    expect(runRecompute).toHaveBeenCalledTimes(1);
    expect(runRecompute).toHaveBeenCalledWith("admin", "auto: new match", new Date(MATCH_DATE));
  });

  it("refreshes the cached screens once the new Ratings are in", async () => {
    await POST(makeRequest(MATCH_BODY));
    jest.mocked(revalidateTag).mockClear();

    await runAfterTasks();

    expect(revalidateTag).toHaveBeenCalledWith(`command-data:${USER_ID}`, "default");
    expect(revalidateTag).toHaveBeenCalledWith("command-data:user-3", "default");
    expect(revalidateTag).toHaveBeenCalledWith("command-data", "default");
  });

  it("logs a failing recalculation without changing the response", async () => {
    jest.mocked(runRecompute).mockRejectedValue(new Error("boom"));
    const errorLog = jest.spyOn(console, "error").mockImplementation(() => {});

    const res = await POST(makeRequest(MATCH_BODY));
    expect(res.status).toBe(201);

    await expect(runAfterTasks()).resolves.toBeUndefined();
    expect(errorLog).toHaveBeenCalledWith(
      expect.stringContaining("Rating recalculation failed"),
      expect.any(Error),
    );
    errorLog.mockRestore();
  });

  it("logs a recalculation the concurrency guard deferred", async () => {
    jest.mocked(runRecompute).mockResolvedValue({
      runId: "run-0",
      matchesReplayed: 0,
      snapshotsWritten: 0,
      playersUpdated: 0,
      ratingsDeferred: true,
    });
    const warnLog = jest.spyOn(console, "warn").mockImplementation(() => {});

    await POST(makeRequest(MATCH_BODY));
    await runAfterTasks();

    expect(warnLog).toHaveBeenCalledWith(expect.stringContaining("nightly run"));
    warnLog.mockRestore();
  });

  it("schedules nothing when the Match isn't saved", async () => {
    // The same Match, recorded earlier the same day.
    jest.mocked(prisma.match.findMany).mockResolvedValue([
      {
        id: "earlier-match",
        matchDate: new Date(MATCH_DATE),
        tag: null,
        voidedAt: null,
        enteredByUserId: "someone-else",
        enteredBy: { displayName: "Emery" },
        participants: [
          { playerId: ME.id, team: 1 },
          { playerId: PARTNER.id, team: 1 },
          { playerId: OPP1.id, team: 2 },
          { playerId: OPP2.id, team: 2 },
        ],
        games: [{ team1Score: 11, team2Score: 9 }],
      },
    ] as never);

    const res = await POST(makeRequest(MATCH_BODY));

    expect(res.status).toBe(409);
    expect(after).not.toHaveBeenCalled();
  });
});
