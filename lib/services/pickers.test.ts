/**
 * What the Stats and Matchups screens read before a Projection: the viewer's
 * recent opponents and the Events they can pick. #73 moved these reads onto
 * the screens' data source; the expected answers are what the pages showed
 * before the move. Every name is made up.
 */

jest.mock("@/lib/db", () => ({
  prisma: {
    matchParticipant: { findMany: jest.fn() },
    match: { findMany: jest.fn() },
  },
}));

import { prisma } from "@/lib/db";
import { databaseSourceFor } from "@/lib/screen-data/database";

const databaseSource = databaseSourceFor("founders-club");
import { eventTags, lastEventPlayed, recentOpponents } from "./pickers";

const person = (id: string, displayName: string, more: object = {}) => ({
  id,
  displayName,
  rating: 1000 + displayName.length,
  claimed: true,
  optOutPredictions: false,
  _count: { matchParticipants: 7 },
  ...more,
});
const meeting = (...players: ReturnType<typeof person>[]) => ({
  match: { participants: players.map((player) => ({ playerId: player.id, player })) },
});

const ME = person("me", "Riley");

beforeEach(() => jest.clearAllMocks());

describe("recentOpponents", () => {
  it("lists the other Players of recent Matches once each, newest first, at most 8", async () => {
    const others = ["Casey", "Morgan", "Drew", "Avery", "Quinn", "Jordan", "Sky", "Rowan", "Emery"].map((n, i) =>
      person(`p${i}`, n),
    );
    jest.mocked(prisma.matchParticipant.findMany).mockResolvedValue([
      meeting(ME, others[0]!, others[1]!, others[2]!),
      meeting(ME, others[0]!, others[3]!, others[4]!),
      meeting(ME, others[5]!, others[6]!, others[7]!),
      meeting(ME, others[8]!, others[1]!, others[2]!),
    ] as never);

    const list = await recentOpponents(databaseSource, "me", { skipOptedOut: false });

    expect(list.map((p) => p.displayName)).toEqual(["Casey", "Morgan", "Drew", "Avery", "Quinn", "Jordan", "Sky", "Rowan"]);
    expect(list[0]).toEqual({ id: "p0", displayName: "Casey", rating: 1005, claimed: true, matchCount: 7 });
  });

  it("leaves out Players who opted out of Projections when asked", async () => {
    jest.mocked(prisma.matchParticipant.findMany).mockResolvedValue([
      meeting(ME, person("p1", "Casey", { optOutPredictions: true }), person("p2", "Morgan")),
    ] as never);

    expect((await recentOpponents(databaseSource, "me", { skipOptedOut: true })).map((p) => p.id)).toEqual(["p2"]);
    expect((await recentOpponents(databaseSource, "me", { skipOptedOut: false })).map((p) => p.id)).toEqual(["p1", "p2"]);
  });
});

describe("eventTags", () => {
  const tagged = [
    { tag: "Winter League", matchDate: new Date("2026-12-20") },
    { tag: "Holiday Cup", matchDate: new Date("2026-12-18") },
    { tag: "Winter League", matchDate: new Date("2026-12-13") },
    { tag: "Autumn Open", matchDate: new Date("2026-10-04") },
  ];

  it("lists each Event once, latest Match first", async () => {
    jest.mocked(prisma.match.findMany).mockResolvedValue(tagged as never);
    expect(await eventTags(databaseSource, { isAdmin: false, playerId: "me" })).toEqual([
      "Winter League",
      "Holiday Cup",
      "Autumn Open",
    ]);
  });

  it("shows a Player only their own Events, and an admin every Event", async () => {
    jest.mocked(prisma.match.findMany).mockResolvedValue([] as never);
    await eventTags(databaseSource, { isAdmin: false, playerId: "me" });
    await eventTags(databaseSource, { isAdmin: true, playerId: "me" });
    const wheres = jest.mocked(prisma.match.findMany).mock.calls.map(([a]) => (a as { where: object }).where);
    expect(wheres).toEqual([
      { clubId: "founders-club", voidedAt: null, tag: { not: null }, participants: { some: { playerId: "me" } } },
      { clubId: "founders-club", voidedAt: null, tag: { not: null } },
    ]);
  });

  it("shows no Events to an Account with no Player", async () => {
    expect(await eventTags(databaseSource, { isAdmin: false, playerId: null })).toEqual([]);
  });
});

describe("lastEventPlayed (#94)", () => {
  it("is the Event of the Player's latest tagged Match, not counting Void ones", async () => {
    jest.mocked(prisma.match.findMany).mockResolvedValue([
      { tag: "Holiday Cup", matchDate: new Date("2026-12-20") },
      { tag: "Winter League", matchDate: new Date("2026-12-13") },
    ] as never);
    expect(await lastEventPlayed(databaseSource, "me")).toBe("Holiday Cup");
    const [args] = jest.mocked(prisma.match.findMany).mock.calls.at(-1)!;
    expect((args as { where: object }).where).toEqual({
      clubId: "founders-club",
      voidedAt: null,
      tag: { not: null },
      participants: { some: { playerId: "me" } },
    });
  });

  it("is none when the Player has played in no Event", async () => {
    jest.mocked(prisma.match.findMany).mockResolvedValue([] as never);
    expect(await lastEventPlayed(databaseSource, "me")).toBeNull();
  });

  it("is none for an Account with no Player, even an Admin", async () => {
    jest.mocked(prisma.match.findMany).mockClear();
    expect(await lastEventPlayed(databaseSource, null)).toBeNull();
    expect(prisma.match.findMany).not.toHaveBeenCalled();
  });
});
