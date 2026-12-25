/**
 * PATCH /api/matches/[id]: a Recorder can fix their own Match until the end of
 * the Club Day on which it was recorded (midnight, New York time) (#31).
 */

import { NextRequest } from "next/server";

jest.mock("next/cache", () => ({ revalidateTag: jest.fn() }));
jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/services/recompute", () => ({
  runRecompute: jest.fn().mockResolvedValue({ ratingsDeferred: false }),
}));
jest.mock("@/lib/db", () => ({
  prisma: {
    match: { findUnique: jest.fn(), findFirst: jest.fn() },
    matchParticipant: { findMany: jest.fn() },
    // The Match's Club, open, not closed (#85).
    club: { findUnique: jest.fn(async () => ({ closedAt: null })) },
    $transaction: jest.fn(),
  },
}));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { fakeEvents } from "@/lib/services/fake-events";
import { PATCH } from "./route";

const ME_USER = "user-me";

/** Recorded at 2 pm on Mar 31 in New York. */
const RECORDED_AT = new Date("2026-03-31T18:00:00.000Z");

const MATCH = {
  clubId: "founders-club",
  id: "m1",
  enteredByUserId: ME_USER,
  matchDate: RECORDED_AT,
  createdAt: RECORDED_AT,
  voidedAt: null,
  tag: null,
};

let events: ReturnType<typeof fakeEvents>;
let updateMatch: jest.Mock;

function patch(body: object) {
  return PATCH(
    new NextRequest("http://localhost/api/matches/m1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: "m1" }) },
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: ME_USER, role: "user" } } as never);
  jest.mocked(prisma.match.findUnique).mockResolvedValue(MATCH as never);
  jest.mocked(prisma.match.findFirst).mockResolvedValue(null);
  jest.mocked(prisma.matchParticipant.findMany).mockResolvedValue([
    { playerId: "p1", team: 1 },
    { playerId: "p2", team: 1 },
    { playerId: "p3", team: 2 },
    { playerId: "p4", team: 2 },
  ] as never);
  events = fakeEvents([{ id: "e1", name: "Sat Social", nameKey: "sat social", createdByUserId: "user-other" }]);
  updateMatch = jest.fn();
  jest.mocked(prisma.$transaction).mockImplementation((async (fn: (tx: unknown) => unknown) =>
    fn({
      game: { deleteMany: jest.fn(), createMany: jest.fn() },
      event: events.table,
      match: {
        update: updateMatch,
        findUnique: jest.fn().mockResolvedValue({ ...MATCH, games: [] }),
      },
    })) as never);
});

afterEach(() => {
  jest.useRealTimers();
});

function at(iso: string) {
  jest.useFakeTimers({ now: new Date(iso), doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
}

describe("the correction window", () => {
  it("accepts a fix hours after recording, just before club midnight", async () => {
    at("2026-04-01T03:59:00.000Z"); // 11:59 pm Mar 31 in New York

    const res = await patch({ games: [{ gameOrder: 1, team1Score: 11, team2Score: 7 }] });

    expect(res.status).toBe(200);
    expect(prisma.$transaction).toHaveBeenCalled();
  });

  it("refuses a fix just after club midnight", async () => {
    at("2026-04-01T04:01:00.000Z"); // 12:01 am Apr 1 in New York

    const res = await patch({ games: [{ gameOrder: 1, team1Score: 11, team2Score: 7 }] });

    expect(res.status).toBe(403);
    expect((await res.json()).error).toMatch(/midnight/);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("answers with the end of the Club Day as the time the window closes", async () => {
    at("2026-03-31T18:30:00.000Z");

    const res = await patch({ tag: "Tuesday Ladder" });
    const body = await res.json();

    expect(body.match.editExpiresAt).toBe("2026-04-01T04:00:00.000Z");
  });

  it("still refuses someone else's Match", async () => {
    at("2026-03-31T18:30:00.000Z");
    jest.mocked(prisma.match.findUnique).mockResolvedValue({ ...MATCH, enteredByUserId: "someone-else" } as never);

    const res = await patch({ tag: "Tuesday Ladder" });

    expect(res.status).toBe(403);
  });
});

describe("the Event", () => {
  beforeEach(() => at("2026-03-31T18:30:00.000Z"));
  const savedTag = () => updateMatch.mock.calls[0][0].data.tag;

  it("is the existing one for a Tag in other case or spacing", async () => {
    await patch({ tag: "sat  social" });

    expect(savedTag()).toBe("Sat Social");
    expect(events.rows).toHaveLength(1);
  });

  it("is created for a new Tag, and left out for none", async () => {
    await patch({ tag: "Tuesday Ladder" });
    expect(events.rows[1]).toMatchObject({ name: "Tuesday Ladder", createdByUserId: ME_USER });

    updateMatch.mockClear();
    await patch({ tag: "  " });
    expect(savedTag()).toBeNull();
    expect(events.rows).toHaveLength(2);
  });
});
