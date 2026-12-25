/**
 * POST /api/matches answers as soon as the batch is saved. The Rating
 * recalculation runs after the response, through Next's after() (#29), once
 * per batch (#32).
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

import { after } from "next/server";
import { revalidateTag } from "next/cache";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { clubRoleTable, type HeldRole } from "@/lib/testing/club-role-table";

// Nobody here holds a Club role (#77): an ordinary Player records.
const roles: HeldRole[] = [];
beforeEach(() => {
  roles.splice(0, roles.length);
  Object.assign(prisma, { clubRole: clubRoleTable(roles) });
});
import { runRecompute } from "@/lib/services/recompute";
import { POST } from "./route";
import { ME, ME_USER, KNOWN_PLAYERS, at, batchRequest, earlierMatch, fakeTx, myMatch } from "./test-fixtures";

const RECEIVED_AT = "2026-03-31T12:00:00.000Z";
const BATCH = { matches: [myMatch()] };

/** The tasks the route handed to after(), run once the response is sent. */
let afterTasks: Array<() => unknown>;

async function runAfterTasks() {
  for (const task of afterTasks) await task();
}

const post = () => POST(batchRequest(BATCH));

beforeEach(() => {
  jest.clearAllMocks();
  at(RECEIVED_AT);
  afterTasks = [];
  jest.mocked(after).mockImplementation((task) => {
    afterTasks.push(task as () => unknown);
  });
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: ME_USER, role: "user" } } as never);
  jest.mocked(prisma.user.findUnique).mockResolvedValue({ id: ME_USER, displayName: "Avery", player: ME } as never);
  jest.mocked(prisma.player.findMany).mockImplementation((async (args: { where: { id: { in: string[] } } }) =>
    KNOWN_PLAYERS.filter((p) => args.where.id.in.includes(p.id))) as never);
  jest.mocked(prisma.player.findFirst).mockResolvedValue(null);
  jest.mocked(prisma.match.findMany).mockResolvedValue([] as never);
  const tx = fakeTx();
  jest.mocked(prisma.$transaction).mockImplementation((async (fn: (t: unknown) => unknown) => fn(tx)) as never);
  jest.mocked(runRecompute).mockResolvedValue({
    runId: "run-1",
    matchesReplayed: 1,
    snapshotsWritten: 4,
    playersUpdated: 4,
  });
});

afterEach(() => {
  jest.useRealTimers();
});

describe("POST /api/matches: Ratings recalculate after the response", () => {
  it("answers 201 before any recalculation runs", async () => {
    const res = await post();

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.matches[0].id).toBe("m0");
    expect(runRecompute).not.toHaveBeenCalled();
  });

  it("schedules exactly one recalculation, from the batch's earliest date", async () => {
    await post();

    expect(after).toHaveBeenCalledTimes(1);
    await runAfterTasks();
    expect(runRecompute).toHaveBeenCalledTimes(1);
    expect(runRecompute).toHaveBeenCalledWith("admin", "auto: new match", new Date(RECEIVED_AT));
  });

  it("refreshes the cached screens once the new Ratings are in", async () => {
    await post();
    jest.mocked(revalidateTag).mockClear();

    await runAfterTasks();

    expect(revalidateTag).toHaveBeenCalledWith(`command-data:${ME_USER}`, "default");
    expect(revalidateTag).toHaveBeenCalledWith("command-data:user-3", "default");
    expect(revalidateTag).toHaveBeenCalledWith("command-data", "default");
  });

  it("logs a failing recalculation without changing the response", async () => {
    jest.mocked(runRecompute).mockRejectedValue(new Error("boom"));
    const errorLog = jest.spyOn(console, "error").mockImplementation(() => {});

    const res = await post();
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

    await post();
    await runAfterTasks();

    expect(warnLog).toHaveBeenCalledWith(expect.stringContaining("nightly run"));
    warnLog.mockRestore();
  });

  it("schedules nothing when the batch isn't saved", async () => {
    jest.mocked(prisma.match.findMany).mockResolvedValue([earlierMatch({ matchDate: RECEIVED_AT })] as never);

    const res = await post();

    expect(res.status).toBe(409);
    expect(after).not.toHaveBeenCalled();
  });
});
