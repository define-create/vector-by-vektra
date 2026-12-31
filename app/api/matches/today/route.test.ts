/**
 * GET /api/matches/today (#146): Today's Matches, the Matches you recorded this Club Day under the
 * Event in use, newest first, for Enter Match's Today sheet and its count. The tables are in
 * memory. Every name is made up.
 */

import { NextRequest } from "next/server";

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/db", () => ({ prisma: {} }));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { fakeEvents } from "@/lib/services/fake-events";
import { GET } from "./route";

const ME = "user-me";
// 9 pm on Dec 18 in New York, already Dec 19 in UTC.
const NOW = new Date("2026-12-19T02:00:00.000Z");

interface Match {
  id: string;
  clubId: string;
  tag: string | null;
  enteredByUserId: string;
  matchDate: Date;
  createdAt: Date;
  voidedAt: Date | null;
  participants: { playerId: string; team: number; player: { displayName: string } }[];
  games: { gameOrder: number; team1Score: number; team2Score: number }[];
}

const NAMES: Record<string, string> = { "p-me": "Riley", "p-jo": "Jo", "p-lee": "Lee", "p-sam": "Sam", "p-kit": "Kit", "p-max": "Max", "p-ash": "Ash" };
const teams = (team1: string[], team2: string[]) => [
  ...team1.map((playerId) => ({ playerId, team: 1, player: { displayName: NAMES[playerId]! } })),
  ...team2.map((playerId) => ({ playerId, team: 2, player: { displayName: NAMES[playerId]! } })),
];
const game = (team1Score: number, team2Score: number, gameOrder = 1) => ({ gameOrder, team1Score, team2Score });

let matches: Match[];

const match = (id: string, at: string, more: Partial<Match> = {}): Match => ({
  id,
  clubId: "founders-club",
  tag: "Sat Social",
  enteredByUserId: ME,
  matchDate: new Date(at),
  createdAt: new Date(at),
  voidedAt: null,
  participants: teams(["p-jo", "p-me"], ["p-lee", "p-sam"]),
  games: [game(11, 7)],
  ...more,
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: NOW });
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: ME, role: "user" } } as never);
  const events = fakeEvents([{ id: "sat", name: "Sat Social", nameKey: "sat social", createdByUserId: "user-2" }]);
  matches = [
    match("first", "2026-12-18T15:15:00.000Z"),
    match("newest", "2026-12-19T01:58:00.000Z"),
    match("middle", "2026-12-18T20:42:00.000Z"),
    match("yesterday", "2026-12-18T04:59:59.000Z"), // a second before midnight in New York
    match("void", "2026-12-18T21:00:00.000Z", { voidedAt: NOW }),
    match("other-event", "2026-12-18T21:00:00.000Z", { tag: "Open Play" }),
    match("someone-elses", "2026-12-18T21:00:00.000Z", { enteredByUserId: "user-2" }),
    match("other-club", "2026-12-18T21:00:00.000Z", { clubId: "club-harbour" }),
    match("no-event", "2026-12-18T21:00:00.000Z", { tag: null }),
  ];

  type Where = { clubId: string; tag: string | null; enteredByUserId: string; matchDate: { gte: Date }; voidedAt: null };
  const find = ({ where }: { where: Where }) =>
    matches
      .filter(
        (m) =>
          m.clubId === where.clubId &&
          m.tag === where.tag &&
          m.enteredByUserId === where.enteredByUserId &&
          m.matchDate >= where.matchDate.gte &&
          !m.voidedAt,
      )
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  Object.assign(prisma, {
    user: { findUnique: jest.fn(async () => ({ openClubId: null, vectorTeamSince: null, player: { deletedAt: null, clubMemberships: [{ clubId: "founders-club" }] }, clubRoles: [] })) },
    club: { findUnique: jest.fn(async () => ({ name: "Founders Club", timeZone: "America/New_York" })) },
    event: events.table,
    match: { findMany: jest.fn(async (args) => find(args)) },
    player: { findFirst: jest.fn(async ({ where }: { where: { userId: string } }) => (where.userId === ME ? { id: "p-me" } : null)) },
  });
});
afterEach(() => jest.useRealTimers());

const today = async (query = "") => {
  const res = await GET(new NextRequest(`http://localhost/api/matches/today${query}`));
  return { status: res.status, body: await res.json() };
};
const ids = (body: { matches: { id: string }[] }) => body.matches.map((m) => m.id);

it("lists the Matches you recorded this Club Day under the Event, newest first", async () => {
  const { status, body } = await today("?event=Sat%20Social");
  expect(status).toBe(200);
  // Not yesterday's, a Void one, another Event's, someone else's or another Club's.
  expect(ids(body)).toEqual(["newest", "middle", "first"]);
});

it("takes the Event in any spelling", async () => {
  expect(ids((await today("?event=sat%20%20SOCIAL")).body)).toEqual(["newest", "middle", "first"]);
});

it("lists those recorded with No Event when no Event is given", async () => {
  expect(ids((await today()).body)).toEqual(["no-event"]);
});

it("says when each was recorded", async () => {
  const { body } = await today("?event=Sat%20Social");
  expect(body.matches[0]).toEqual(expect.objectContaining({ id: "newest", recordedAt: "2026-12-19T01:58:00.000Z" }));
});

describe("the result, as you played it", () => {
  const resultOf = async (more: Partial<Match>) => {
    matches = [match("one", "2026-12-18T21:00:00.000Z", more)];
    return (await today("?event=Sat%20Social")).body.matches[0].result;
  };

  it("puts your Team first, with you first in it", async () => {
    expect(await resultOf({ participants: teams(["p-jo", "p-me"], ["p-lee", "p-sam"]), games: [game(11, 7)] })).toBe(
      "Riley & Jo beat Lee & Sam 11–7",
    );
  });

  it("says lost to, with the score from your side, when you were Team 2", async () => {
    expect(await resultOf({ participants: teams(["p-max", "p-ash"], ["p-kit", "p-me"]), games: [game(11, 9)] })).toBe(
      "Riley & Kit lost to Max & Ash 9–11",
    );
  });

  it("gives every Game's score from your side", async () => {
    expect(
      await resultOf({ participants: teams(["p-lee", "p-sam"], ["p-me", "p-jo"]), games: [game(11, 9, 2), game(5, 11, 1), game(3, 11, 3)] }),
    ).toBe("Riley & Jo beat Lee & Sam 11–5, 9–11, 11–3");
  });

  it("puts the winners first when you recorded it for Others", async () => {
    expect(await resultOf({ participants: teams(["p-max", "p-ash"], ["p-kit", "p-lee"]), games: [game(6, 11)] })).toBe(
      "Kit & Lee beat Max & Ash 11–6",
    );
  });
});

it("asks for a sign-in", async () => {
  jest.mocked(getServerSession).mockResolvedValue(null);
  expect((await today()).status).toBe(401);
});
