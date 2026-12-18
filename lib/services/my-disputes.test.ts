/**
 * @jest-environment node
 *
 * The Disputes card's lists (#49).
 */

jest.mock("@/lib/db", () => ({ prisma: { dispute: { findMany: jest.fn() } } }));

import { prisma } from "@/lib/db";
import { getMyDisputes } from "./my-disputes";

const ME = "user-me";
const NOW = new Date("2026-12-18T20:00:00Z"); // 3 pm on Dec 18 in New York

const seats = (names: string[]) =>
  names.map((displayName, i) => ({ team: i < 2 ? 1 : 2, player: { id: displayName, displayName } }));
const game = (a: number, b: number) => [{ team1Score: a, team2Score: b }];
const FOUR = ["Avery", "Blake", "Casey", "Drew"];

function row(id: string, over: object = {}, match: object = {}) {
  return {
    id,
    raisedByUserId: "user-avery",
    raisedBy: { displayName: "Avery" },
    raisedAt: new Date("2026-12-18T19:00:00Z"),
    status: "open",
    settledAt: null,
    team1Score: 9,
    team2Score: 11,
    note: null,
    players: seats(FOUR).map((s) => ({ ...s, newName: null })),
    correction: null,
    match: {
      enteredByUserId: ME,
      enteredBy: { displayName: "Gray" },
      createdAt: new Date("2026-12-18T18:00:00Z"),
      tag: "Tuesday Ladder",
      voidedAt: null,
      participants: seats(FOUR),
      games: game(11, 9),
      ...match,
    },
    ...over,
  };
}

const read = async (...rows: object[]) => {
  jest.mocked(prisma.dispute.findMany).mockResolvedValue(rows as never);
  return getMyDisputes(ME, NOW);
};

it("asks for the Account's own: open on Matches that count, or settled in the last 7 Club Days", async () => {
  await read();
  expect(jest.mocked(prisma.dispute.findMany).mock.calls[0]![0]!.where).toEqual({
    AND: [
      { OR: [{ raisedByUserId: ME }, { match: { enteredByUserId: ME } }] },
      {
        OR: [
          { status: "open", match: { voidedAt: null } },
          { status: { not: "open" }, settledAt: { gte: new Date("2026-12-11T05:00:00Z") } },
        ],
      },
    ],
  });
});

it("lists open ones on my Matches, which I can accept on the day I recorded them", async () => {
  const yesterday = { createdAt: new Date("2026-12-18T04:59:00Z") }; // just before club midnight
  const { onMyMatches, raisedByMe, settled } = await read(row("today"), row("older", {}, yesterday));
  expect(onMyMatches.map((d) => [d.id, d.canAccept])).toEqual([["today", true], ["older", false]]);
  expect(onMyMatches[0]).toMatchObject({
    raisedBy: "Avery",
    mine: false,
    recordedBy: null,
    recorded: "Avery & Blake beat Casey & Drew 11–9",
    proposed: "Casey & Drew beat Avery & Blake 11–9",
    event: "Tuesday Ladder",
  });
  expect([raisedByMe, settled]).toEqual([[], []]);
});

it("lists open ones I raised, which I can't accept", async () => {
  const { onMyMatches, raisedByMe } = await read(row("d1", { raisedByUserId: ME }, { enteredByUserId: "user-gray" }));
  expect(onMyMatches).toEqual([]);
  expect(raisedByMe).toMatchObject([{ id: "d1", mine: true, recordedBy: "Gray", canAccept: false }]);
});

it("lists one I raised on my own Match once", async () => {
  const { onMyMatches, raisedByMe } = await read(row("d1", { raisedByUserId: ME }));
  expect(onMyMatches).toMatchObject([{ id: "d1", mine: true }]);
  expect(raisedByMe).toEqual([]);
});

it("lists either kind settled, the last settled first, with its outcome and the Match's result now", async () => {
  const settledAt = (day: number) => new Date(`2026-12-${day}T15:00:00Z`);
  const { settled, onMyMatches, raisedByMe } = await read(
    row("rejected", { status: "rejected", settledAt: settledAt(15) }),
    row("adjusted", {
      status: "adjusted",
      settledAt: settledAt(17),
      raisedByUserId: ME,
      correction: { participants: seats(["Avery", "Emery", "Casey", "Drew"]), games: game(8, 11) },
    }, { enteredByUserId: "user-gray", voidedAt: settledAt(17) }),
    row("removed", { status: "adjusted", settledAt: settledAt(16) }, { voidedAt: settledAt(16) }),
    row("already-right", { status: "accepted", settledAt: settledAt(14) }),
  );
  expect(settled.map((d) => [d.id, d.outcome, d.correction, d.removed])).toEqual([
    ["adjusted", "adjusted", "Casey & Drew beat Avery & Emery 11–8", false],
    ["removed", "adjusted", null, true],
    ["rejected", "rejected", null, false],
    ["already-right", "accepted", null, false],
  ]);
  expect([onMyMatches, raisedByMe]).toEqual([[], []]);
});
