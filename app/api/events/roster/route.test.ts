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
import { openClubTable, withAccountReads } from "@/lib/testing/club-role-table";
import { DELETE, GET, POST } from "./route";

const ME = "user-me";

interface Player {
  id: string;
  displayName: string;
  userId: string | null;
  deletedAt: Date | null;
  /** The Club they're a Member of. */
  club: string;
  /** Removed from that Club. */
  left?: boolean;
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

const player = (id: string, displayName: string, more: Partial<Player> = {}): Player => ({
  id,
  displayName,
  userId: null,
  deletedAt: null,
  club: "founders-club",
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
  // A Roster is read by its Event's name key and Club (#81).
  const eventIdOf = (where: { nameKey: string; clubId: string }) =>
    events.rows.find((e) => e.nameKey === where.nameKey && (e.clubId ?? "founders-club") === where.clubId)?.id;
  const find = (id: string) => players.find((p) => p.id === id)!;

  Object.assign(prisma, {
    event: events.table,
    player: {
      // Your own Player, or a current Member of the open Club.
      count: jest.fn(
        async ({ where }) =>
          players.filter(
            (p) =>
              where.id.in.includes(p.id) &&
              !p.deletedAt &&
              (p.userId === where.OR[0].userId ||
                (p.club === where.OR[1].clubMemberships.some.clubId && !p.left)),
          ).length,
      ),
      // The open Club's Unclaimed Players with a name.
      findMany: jest.fn(async ({ where, take }) =>
        players
          .filter(
            (p) =>
              p.displayName.toLowerCase() === where.displayName.equals.toLowerCase() &&
              !p.userId &&
              !p.deletedAt &&
              p.club === where.clubMemberships.some.clubId,
          )
          .slice(0, take),
      ),
      create: jest.fn(async ({ data }) => {
        const created = player(`new-${players.length}`, data.displayName, { club: data.clubMemberships.create.clubId });
        players.push(created);
        return created;
      }),
    },
    rosterEntry: {
      findMany: jest.fn(async ({ where }) =>
        entries
          .filter((e) => e.eventId === eventIdOf(where.event) && !find(e.playerId).deletedAt)
          .map((e) => ({ ...e, player: find(e.playerId) })),
      ),
      createMany: jest.fn(async ({ data }: { data: Entry[] }) => {
        for (const row of data) {
          if (!entries.some((e) => e.eventId === row.eventId && e.playerId === row.playerId)) entries.push(row);
        }
      }),
      deleteMany: jest.fn(async ({ where }) => {
        entries = entries.filter(
          (e) => !(e.playerId === where.playerId && e.eventId === eventIdOf(where.event)),
        );
      }),
    },
    club: openClubTable(),
    user: withAccountReads(),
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
    });
  });

  it("is empty for an Event that doesn't exist yet, and creates nothing", async () => {
    expect(await (await read("12/18 · Sam")).json()).toEqual({ players: [] });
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

  it("refuses a Player of another Club, or one removed from this one, and adds nobody", async () => {
    players.push(player("p-glenn", "Glenn", { club: "club-harbour" }), player("p-dale", "Dale", { left: true }));
    for (const id of ["p-glenn", "p-dale"]) {
      const res = await add({ event: "Sat Social", playerIds: ["p-casey", id] });
      expect(res.status).toBe(422);
      expect(await res.json()).toEqual({ error: "One of these Players isn't a Member of this Club" });
    }
    expect(entries).toHaveLength(3);
  });

  it("lets you add your own Player", async () => {
    players[0].club = "club-harbour";
    expect(await namesIn(await add({ event: "Sat Social", playerIds: ["p-sam"] }))).toContain("Sam");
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

  it("looks for a new name only among the open Club's Players, and makes a new one a Member there (#80)", async () => {
    players.push(player("p-quinn-h", "Quinn", { club: "club-harbour" }));
    const newNames = [{ name: "quinn", confirmed: true }];
    expect(await namesIn(await add({ event: "Tuesday Ladder", newNames }))).toEqual(["quinn"]);
    expect(players.at(-1)).toMatchObject({ displayName: "quinn", club: "founders-club" });
  });

  it("asks which one when two of the open Club's Unclaimed Players have the name, and adds nothing (#80)", async () => {
    players.push(player("p-casey-2", "casey"));
    const res = await add({ event: "Tuesday Ladder", newNames: [{ name: "Casey", confirmed: true }] });
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe("Which Casey? More than one Player in this Club has that name: choose one");
    expect(entries).toHaveLength(3);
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

it("asks an Account in no Club to record its first Match before changing a Roster (#83)", async () => {
  Object.assign(prisma, { user: { findUnique: jest.fn(async () => ({ openClubId: null, vectorTeamSince: null })) } });
  const res = await add({ event: "Winter Cup", playerIds: ["p-casey"] });
  expect(res.status).toBe(409);
  expect((await res.json()).error).toBe("Record your first Match to start your Club.");
  expect(events.rows).toHaveLength(2);
});

describe("another Club's Event (#81)", () => {
  beforeEach(() => {
    events.rows.push({ id: "cup", name: "Harbour Cup", nameKey: "harbour cup", createdByUserId: "user-3", clubId: "club-harbour" });
    entries.push({ eventId: "cup", playerId: "p-casey", addedByUserId: "user-3", source: "added" });
  });

  it("shows no Roster for it", async () => {
    expect(await (await read("Harbour Cup")).json()).toEqual({ players: [] });
  });

  it("refuses adding to it, as a name that's taken, and adds nothing", async () => {
    const res = await add({ event: "harbour cup", playerIds: ["p-riley"] });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "Another Club already has an Event called “harbour cup”. Choose another name." });
    expect(entries).toHaveLength(4);
  });

  it("removes nobody from it", async () => {
    await remove("Harbour Cup", "p-casey");
    expect(entries).toHaveLength(4);
  });
});

it("removes a Player from this Roster only, and twice is fine", async () => {
  await add({ event: "Tuesday Ladder", playerIds: ["p-riley"] });
  expect(await namesIn(await remove("Sat Social", "p-riley"))).toEqual(["Sam"]);
  expect((await remove("Sat Social", "p-riley")).status).toBe(200);
  expect(await namesIn(await read("Tuesday Ladder"))).toEqual(["Riley"]);
});
