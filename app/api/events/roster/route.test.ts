/**
 * An Event's Roster (#38): reading, adding by hand, new Players, copying and
 * removing. The tables are in memory. Every name is made up.
 */

import { NextRequest } from "next/server";

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/db", () => ({ prisma: {} }));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { fakeEvents } from "@/lib/services/fake-events";
import { DELETE, GET, POST } from "./route";

const ME = "user-me";

interface Player {
  id: string;
  displayName: string;
  userId: string | null;
  deletedAt: Date | null;
}
interface Entry {
  eventId: string;
  playerId: string;
  addedByUserId: string;
  source: "added" | "recorded";
}

let players: Player[];
let entries: Entry[];
let events: ReturnType<typeof fakeEvents>;
let countMatches: jest.Mock;

const player = (id: string, displayName: string, more: Partial<Player> = {}): Player => ({
  id,
  displayName,
  userId: null,
  deletedAt: null,
  ...more,
});

beforeEach(() => {
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: ME, role: "user" } } as never);
  players = [
    player("p-sam", "Sam", { userId: ME }),
    player("p-riley", "Riley"),
    player("p-casey", "Casey"),
    player("p-gone", "Gone", { deletedAt: new Date() }),
  ];
  events = fakeEvents([
    { id: "sat", name: "Sat Social", nameKey: "sat social", createdByUserId: "user-2" },
    { id: "tue", name: "Tuesday Ladder", nameKey: "tuesday ladder", createdByUserId: "user-2" },
  ]);
  entries = [
    { eventId: "sat", playerId: "p-sam", addedByUserId: "user-2", source: "added" },
    { eventId: "sat", playerId: "p-riley", addedByUserId: "user-2", source: "recorded" },
    { eventId: "sat", playerId: "p-gone", addedByUserId: "user-2", source: "recorded" },
  ];
  const eventIdOf = (key: string) => events.rows.find((e) => e.nameKey === key)?.id;
  const find = (id: string) => players.find((p) => p.id === id)!;

  countMatches = jest.fn().mockResolvedValue(0);
  Object.assign(prisma, {
    match: { count: countMatches },
    event: events.table,
    player: {
      count: jest.fn(async ({ where }) => players.filter((p) => where.id.in.includes(p.id) && !p.deletedAt).length),
      findFirst: jest.fn(
        async ({ where }) =>
          players.find(
            (p) => p.displayName.toLowerCase() === where.displayName.equals.toLowerCase() && !p.userId && !p.deletedAt,
          ) ?? null,
      ),
      create: jest.fn(async ({ data }) => {
        const created = player(`new-${players.length}`, data.displayName);
        players.push(created);
        return created;
      }),
    },
    rosterEntry: {
      findMany: jest.fn(async ({ where }) =>
        entries
          .filter((e) => e.eventId === eventIdOf(where.event.nameKey) && !find(e.playerId).deletedAt)
          .map((e) => ({ ...e, player: find(e.playerId) })),
      ),
      createMany: jest.fn(async ({ data }: { data: Entry[] }) => {
        for (const row of data) {
          if (!entries.some((e) => e.eventId === row.eventId && e.playerId === row.playerId)) entries.push(row);
        }
      }),
      deleteMany: jest.fn(async ({ where }) => {
        entries = entries.filter(
          (e) => !(e.playerId === where.playerId && e.eventId === eventIdOf(where.event.nameKey)),
        );
      }),
    },
    $transaction: jest.fn((fn: (tx: unknown) => unknown) => fn(prisma)),
  });
});

const url = (params: Record<string, string>) => `http://localhost/api/events/roster?${new URLSearchParams(params)}`;
const read = (event: string) => GET(new NextRequest(url({ event })));
const add = (body: unknown) => POST(new NextRequest(url({}), { method: "POST", body: JSON.stringify(body) }));
const remove = (event: string, playerId: string) =>
  DELETE(new NextRequest(url({ event, playerId }), { method: "DELETE" }));
const namesIn = async (res: Response) => (await res.json()).players.map((p: { displayName: string }) => p.displayName);

it("needs an Account for everything", async () => {
  jest.mocked(getServerSession).mockResolvedValue(null);
  const replies = [
    await read("Sat Social"),
    await add({ event: "Sat Social", playerIds: ["p-casey"] }),
    await remove("Sat Social", "p-sam"),
  ];
  for (const res of replies) expect(res.status).toBe(401);
  expect(entries).toHaveLength(3);
});

describe("reading", () => {
  it("lists the Players by name, marking who was recorded and who is you, without deleted Players", async () => {
    expect(await (await read("sat  SOCIAL")).json()).toEqual({
      players: [
        { id: "p-riley", displayName: "Riley", recorded: true, you: false },
        { id: "p-sam", displayName: "Sam", recorded: false, you: true },
      ],
      yourMatchesToday: 0,
    });
  });

  it("counts the Matches you recorded under it this Club Day", async () => {
    // 9 pm on Dec 18 in New York, already Dec 19 in UTC.
    jest.useFakeTimers({ now: new Date("2026-12-19T02:00:00.000Z") });
    try {
      countMatches.mockResolvedValue(2);
      expect((await (await read("sat  SOCIAL")).json()).yourMatchesToday).toBe(2);
      expect(countMatches).toHaveBeenCalledWith({
        where: {
          tag: "Sat Social",
          enteredByUserId: ME,
          voidedAt: null,
          matchDate: { gte: new Date("2026-12-18T05:00:00.000Z") },
        },
      });
    } finally {
      jest.useRealTimers();
    }
  });

  it("is empty for an Event that doesn't exist yet, and creates nothing", async () => {
    expect(await (await read("12/18 · Sam")).json()).toEqual({ players: [], yourMatchesToday: 0 });
    expect(events.rows).toHaveLength(2);
  });
});

describe("adding", () => {
  it("lets any Account add Players by hand, leaving who's there as they are", async () => {
    expect(await namesIn(await add({ event: "Sat Social", playerIds: ["p-casey", "p-riley"] }))).toEqual([
      "Casey",
      "Riley",
      "Sam",
    ]);
    expect(entries.find((e) => e.playerId === "p-casey")).toEqual({
      eventId: "sat",
      playerId: "p-casey",
      addedByUserId: ME,
      source: "added",
    });
    expect(entries.find((e) => e.playerId === "p-riley")!.source).toBe("recorded");
  });

  it("creates the Event when its Roster is the first thing set up", async () => {
    await add({ event: "Winter  Cup", playerIds: ["p-casey"] });
    expect(events.rows[2]).toMatchObject({ name: "Winter Cup", createdByUserId: ME });
    expect(entries.at(-1)!.eventId).toBe(events.rows[2].id);
  });

  it("creates a confirmed new Player once, and reuses an Unclaimed Player of that name", async () => {
    const newNames = ["Zed", "zed", "casey"].map((name) => ({ name, confirmed: true }));
    expect(await namesIn(await add({ event: "Tuesday Ladder", newNames }))).toEqual(["Casey", "Zed"]);
    expect(players).toHaveLength(5);
  });

  it.each([
    ["an unconfirmed new name", { event: "Sat Social", newNames: [{ name: "Zed" }] }, 422],
    ["a Player who doesn't exist", { event: "Sat Social", playerIds: ["nobody"] }, 422],
    ["a deleted Player", { event: "Sat Social", playerIds: ["p-gone"] }, 422],
    ["nobody", { event: "Sat Social" }, 400],
    ["no Event", { playerIds: ["p-casey"] }, 400],
    ["too many", { event: "Sat Social", playerIds: Array.from({ length: 101 }, (_, i) => `p${i}`) }, 400],
    ["a broken body", null, 400],
  ])("refuses %s and changes nothing", async (_what, body, status) => {
    expect((await add(body)).status).toBe(status);
    expect(entries).toHaveLength(3);
    expect(players).toHaveLength(4);
  });
});

it("copies another Event's Roster, as added by hand and without deleted Players", async () => {
  expect(await namesIn(await add({ event: "Tuesday Ladder", copyFrom: "Sat Social" }))).toEqual(["Riley", "Sam"]);
  expect(entries.filter((e) => e.eventId === "tue").map((e) => e.source)).toEqual(["added", "added"]);
  expect(entries.filter((e) => e.eventId === "sat")).toHaveLength(3);
});

it("removes a Player from this Roster only, and twice is fine", async () => {
  await add({ event: "Tuesday Ladder", playerIds: ["p-riley"] });
  expect(await namesIn(await remove("Sat Social", "p-riley"))).toEqual(["Sam"]);
  expect((await remove("Sat Social", "p-riley")).status).toBe(200);
  expect(await namesIn(await read("Tuesday Ladder"))).toEqual(["Riley"]);
});
