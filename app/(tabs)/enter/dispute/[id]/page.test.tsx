/**
 * @jest-environment node
 *
 * Who the Dispute form opens for, and the copy of the Match it starts with (#47).
 */

jest.mock("next-auth", () => ({ getServerSession: jest.fn().mockResolvedValue({ user: { id: "user-me" } }) }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("next/navigation", () => ({
  redirect: jest.fn((to: string) => {
    throw new Error(`redirect ${to}`);
  }),
}));
jest.mock("@/components/enter/match/DisputeView", () => ({ __esModule: true, default: () => null }));
jest.mock("@/lib/db", () => ({
  prisma: {
    player: { findFirst: jest.fn() },
    match: { findUnique: jest.fn() },
    rosterEntry: { findMany: jest.fn().mockResolvedValue([]) },
  },
}));

import { prisma } from "@/lib/db";
import DisputeMatchPage from "./page";

const seat = (playerId: string, displayName: string, team: number) => ({ playerId, team, player: { displayName } });

/** Drew & Avery (me, on Team 2) lost 9–11 to Blake & Casey. */
function match(over: object = {}) {
  return {
    enteredByUserId: "user-gray",
    voidedAt: null,
    matchDate: new Date(),
    createdAt: new Date(),
    tag: null,
    enteredBy: { displayName: "Gray" },
    participants: [seat("p2", "Blake", 1), seat("p3", "Casey", 1), seat("p4", "Drew", 2), seat("p1", "Avery", 2)],
    games: [{ team1Score: 11, team2Score: 9 }],
    disputes: [],
    ...over,
  };
}

const open = () => DisputeMatchPage({ params: Promise.resolve({ id: "m1" }) });
const recorded = (over?: object) => jest.mocked(prisma.match.findUnique).mockResolvedValue(match(over) as never);

beforeEach(() => {
  jest.mocked(prisma.player.findFirst).mockResolvedValue({ id: "p1", displayName: "Avery" } as never);
  recorded();
});

it("starts from the Match with my Team first, and me first in it", async () => {
  const { props } = await open();
  expect(props.recorded).toMatchObject({
    players: [
      { kind: "me", name: "Avery" },
      { kind: "player", id: "p4", name: "Drew" },
      { kind: "player", id: "p2", name: "Blake" },
      { kind: "player", id: "p3", name: "Casey" },
    ],
    scores: [9, 11],
    text: "Blake & Casey beat Avery & Drew 11–9",
  });
  expect(props.recorded.details).toMatch(/^Recorded by Gray today at /);
});

it("leaves the score to enter when the Match had several Games", async () => {
  recorded({ games: [{ team1Score: 11, team2Score: 9 }, { team1Score: 11, team2Score: 4 }] });
  expect((await open()).props.recorded.scores).toEqual([null, null]);
});

it.each<[string, object, string]>([
  ["goes to the Match when it's already disputed", { disputes: [{ status: "open" }] }, "/match/m1"],
  ["goes home when a Dispute on it expired", { disputes: [{ status: "expired" }] }, "/command"],
  ["goes home when I recorded it", { enteredByUserId: "user-me" }, "/command"],
  ["goes home from a Void Match", { voidedAt: new Date() }, "/command"],
  ["goes home after the 7 days", { matchDate: new Date(Date.now() - 9 * 864e5) }, "/command"],
  ["goes home when I'm not in the Match", { participants: [seat("p2", "Blake", 1)] }, "/command"],
])("%s", async (_, over, to) => {
  recorded(over);
  await expect(open()).rejects.toThrow(`redirect ${to}`);
});
