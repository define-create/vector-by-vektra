/**
 * What the Event sheet reads and writes (#37): the default Event, recent
 * Events, search, and creating one. Every name is made up.
 */

import { NextRequest } from "next/server";

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/services/events", () => ({ getEventData: jest.fn() }));
jest.mock("@/lib/db", () => ({
  prisma: {
    user: { findUnique: jest.fn() },
    club: { findUnique: jest.fn() },
    event: { findMany: jest.fn(), findUnique: jest.fn(), createMany: jest.fn(), delete: jest.fn() },
    match: { findMany: jest.fn(), groupBy: jest.fn(), count: jest.fn() },
    $transaction: jest.fn(),
  },
}));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { fakeEvents } from "@/lib/services/fake-events";
import { GET as getDefault } from "./default/route";
import { GET as getRecent } from "./recent/route";
import { GET as getSearch } from "./search/route";
import { DELETE, POST } from "./route";

const ME = "user-me";
// 9 pm on Dec 18 in New York, already Dec 19 in UTC.
const NOW = new Date("2026-12-19T02:00:00.000Z");
const WEEK_AGO = new Date("2026-12-12T02:00:00.000Z");
const MIDNIGHT = new Date("2026-12-18T05:00:00.000Z");

const db = prisma as unknown as {
  user: { findUnique: jest.Mock };
  club: { findUnique: jest.Mock };
  event: { findMany: jest.Mock; findUnique: jest.Mock; createMany: jest.Mock; delete: jest.Mock };
  match: { findMany: jest.Mock; groupBy: jest.Mock; count: jest.Mock };
  $transaction: jest.Mock;
};

beforeEach(() => {
  jest.resetAllMocks();
  jest.useFakeTimers({ now: NOW });
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: ME, role: "user" } } as never);
  db.user.findUnique.mockResolvedValue({ displayName: "Sam", clubRoles: [{ clubId: "founders-club" }] });
  db.club.findUnique.mockResolvedValue({ name: "Founders Club", timeZone: "America/New_York" });
  db.event.findMany.mockResolvedValue([]);
  db.match.findMany.mockResolvedValue([]);
  db.match.groupBy.mockResolvedValue([]);
});
afterEach(() => jest.useRealTimers());

const search = (q: string) => getSearch(new NextRequest(`http://localhost/api/events/search?q=${encodeURIComponent(q)}`));
const create = (body: unknown) =>
  POST(new NextRequest("http://localhost/api/events", { method: "POST", body: JSON.stringify(body) }));

it("needs an Account everywhere", async () => {
  jest.mocked(getServerSession).mockResolvedValue(null);
  for (const res of [await getDefault(), await getRecent(), await search("sat"), await create({ name: "Sat" })]) {
    expect(res.status).toBe(401);
  }
});

describe("the default Event", () => {
  const setUp = (name: string, createdAt: string, rosterChangedAt?: string) => ({
    name,
    createdAt: new Date(createdAt),
    roster: rosterChangedAt ? [{ addedAt: new Date(rosterChangedAt) }] : [],
  });
  const defaultEvent = async () => (await (await getDefault()).json()).event;

  it("is auto-named by the Club Day when nothing was set up, and creates nothing", async () => {
    expect(await defaultEvent()).toBe("12/18 · Sam");
    expect(db.event.createMany).not.toHaveBeenCalled();
  });

  it("follows the open Club's time zone, and says which it is (#81)", async () => {
    // 9 pm in New York is already 2 am the next day in London.
    db.club.findUnique.mockResolvedValue({ name: "Harbour", timeZone: "Europe/London" });
    expect(await (await getDefault()).json()).toEqual({
      event: "12/19 · Sam",
      automatic: "12/19 · Sam",
      timeZone: "Europe/London",
      firstMatch: false,
    });
    expect(db.event.findMany.mock.calls[0][0].where.OR[0].createdAt).toEqual({ gte: new Date("2026-12-19T00:00:00.000Z") });
  });

  it("says an Account in no Club is recording its first Match, which starts its Club (#83)", async () => {
    db.user.findUnique.mockResolvedValue({ displayName: "Sam", clubRoles: [], player: { deletedAt: null, clubMemberships: [] } });
    expect(await (await getDefault()).json()).toMatchObject({ event: "12/18 · Sam", firstMatch: true });
  });

  it("numbers the automatic name when other Clubs already have it, ignoring case and spaces", async () => {
    // Recording in two Clubs on one Club Day gives the same automatic name.
    const otherClubs = new Set(["12/18 · sam", "12/18 · sam 2"]);
    db.event.findUnique.mockImplementation(async ({ where }: { where: { nameKey: string } }) =>
      otherClubs.has(where.nameKey) ? { clubId: "club-harbour" } : null,
    );
    expect(await (await getDefault()).json()).toMatchObject({ event: "12/18 · Sam 3", automatic: "12/18 · Sam 3" });
    expect(db.event.createMany).not.toHaveBeenCalled();
  });

  it("keeps the automatic name when this Club already has it", async () => {
    db.event.findUnique.mockResolvedValue({ clubId: "founders-club" });
    expect(await (await getDefault()).json()).toMatchObject({ event: "12/18 · Sam", automatic: "12/18 · Sam" });
  });

  it("offers the automatic name even when the Event set up comes first", async () => {
    db.event.findMany.mockResolvedValue([setUp("Sat Social", "2026-12-18T16:00:00.000Z")]);
    expect(await (await getDefault()).json()).toMatchObject({ event: "Sat Social", automatic: "12/18 · Sam" });
  });

  it("is the Event this Account set up most recently this Club Day with no Match", async () => {
    db.event.findMany.mockResolvedValue([
      setUp("First Try", "2026-12-18T15:00:00.000Z"),
      setUp("Played Already", "2026-12-18T17:00:00.000Z"),
      setUp("Sat Social", "2026-12-18T16:00:00.000Z"),
    ]);
    db.match.findMany.mockResolvedValue([{ tag: "Played Already" }]);

    expect(await defaultEvent()).toBe("Sat Social");
    expect(db.event.findMany.mock.calls[0][0].where.OR[0]).toEqual({
      createdByUserId: ME,
      createdAt: { gte: MIDNIGHT }, // not yesterday's
    });
  });

  it("counts adding Players to a Roster this Club Day as setting the Event up", async () => {
    db.event.findMany.mockResolvedValue([
      setUp("Made Today", "2026-12-18T16:00:00.000Z"),
      setUp("Alex's Night", "2026-12-10T16:00:00.000Z", "2026-12-18T17:00:00.000Z"),
    ]);

    expect(await defaultEvent()).toBe("Alex's Night");
    expect(db.event.findMany.mock.calls[0][0].where.OR[1]).toEqual({
      roster: { some: { addedByUserId: ME, source: "added", addedAt: { gte: MIDNIGHT } } },
    });
  });

  it("is auto-named again once every Event set up has a Match, not counting Void ones", async () => {
    db.event.findMany.mockResolvedValue([setUp("Sat Social", "2026-12-18T16:00:00.000Z")]);
    db.match.findMany.mockResolvedValue([{ tag: "Sat Social" }]);

    expect(await defaultEvent()).toBe("12/18 · Sam");
    expect(db.match.findMany.mock.calls[0][0].where).toEqual({ clubId: "founders-club", tag: { in: ["Sat Social"] }, voidedAt: null });
  });
});

/** An Event row as the sheet reads it. */
const eventRow = (name: string, createdByUserId: string, createdBy: string, more: object = {}) => ({
  name,
  createdByUserId,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  createdBy: { displayName: createdBy },
  roster: [],
  ...more,
});
const onRoster = (displayName: string, source: "added" | "recorded", addedAt: string) => ({
  source,
  addedAt: new Date(addedAt),
  player: { displayName },
});

describe("recent Events", () => {
  it("lists any Recorder's Events of the last 7 days, newest first, with who made them", async () => {
    db.match.groupBy
      .mockResolvedValueOnce([{ tag: "Tuesday Ladder" }, { tag: "Sat Social" }])
      .mockResolvedValueOnce([
        { tag: "Tuesday Ladder", _count: { id: 12 }, _max: { matchDate: new Date("2026-12-15T23:00:00.000Z") } },
        { tag: "Sat Social", _count: { id: 3 }, _max: { matchDate: new Date("2026-12-18T22:00:00.000Z") } },
      ])
      .mockResolvedValueOnce([{ tag: "Sat Social", _count: { id: 2 } }]);
    db.event.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([
      eventRow("Tuesday Ladder", "user-2", "Alex"),
      eventRow("Sat Social", ME, "Sam", {
        roster: [
          onRoster("Riley", "recorded", "2026-12-18T22:00:00.000Z"),
          onRoster("Casey", "added", "2026-12-18T21:00:00.000Z"),
        ],
      }),
    ]);

    const { events } = await (await getRecent()).json();

    expect(events).toEqual([
      { name: "Sat Social", matches: 3, matchesToday: 2, lastMatchAt: "2026-12-18T22:00:00.000Z", madeByYou: true, madeBy: "Sam", roster: ["Casey", "Riley"] },
      { name: "Tuesday Ladder", matches: 12, matchesToday: 0, lastMatchAt: "2026-12-15T23:00:00.000Z", madeByYou: false, madeBy: "Alex", roster: [] },
    ]);
    const [recent, all, today] = db.match.groupBy.mock.calls.map(([args]) => args.where);
    expect(recent).toEqual({ clubId: "founders-club", tag: { not: null }, voidedAt: null, matchDate: { gte: WEEK_AGO } });
    expect(all.matchDate).toBeUndefined(); // every Match of the Event, not just this week's
    expect(today.matchDate).toEqual({ gte: MIDNIGHT });
  });

  it("includes this Account's own unused Events, placed by when they were created", async () => {
    db.match.groupBy
      .mockResolvedValueOnce([{ tag: "Tuesday Ladder" }])
      .mockResolvedValueOnce([{ tag: "Tuesday Ladder", _count: { id: 12 }, _max: { matchDate: new Date("2026-12-15T23:00:00.000Z") } }])
      .mockResolvedValueOnce([]);
    db.event.findMany.mockResolvedValueOnce([{ name: "Winter Cup" }]).mockResolvedValueOnce([
      eventRow("Tuesday Ladder", "user-2", "Alex"),
      eventRow("Winter Cup", ME, "Sam", { createdAt: new Date("2026-12-17T20:00:00.000Z") }),
    ]);

    const { events } = await (await getRecent()).json();

    expect(events.map((e: { name: string }) => e.name)).toEqual(["Winter Cup", "Tuesday Ladder"]);
    expect(events[0]).toMatchObject({ matches: 0, lastMatchAt: null, madeByYou: true });
    expect(db.event.findMany.mock.calls[0][0].where.OR[0]).toEqual({ createdByUserId: ME, createdAt: { gte: WEEK_AGO } });
  });

  it("includes an Event whose Roster anyone changed, placed by that change", async () => {
    db.match.groupBy
      .mockResolvedValueOnce([{ tag: "Tuesday Ladder" }])
      .mockResolvedValueOnce([
        { tag: "Tuesday Ladder", _count: { id: 12 }, _max: { matchDate: new Date("2026-12-15T23:00:00.000Z") } },
        { tag: "Old Open", _count: { id: 40 }, _max: { matchDate: new Date("2026-06-01T23:00:00.000Z") } },
      ])
      .mockResolvedValueOnce([]);
    db.event.findMany.mockResolvedValueOnce([{ name: "Old Open" }]).mockResolvedValueOnce([
      eventRow("Tuesday Ladder", "user-2", "Alex"),
      eventRow("Old Open", "user-2", "Alex", { roster: [onRoster("Casey", "added", "2026-12-17T20:00:00.000Z")] }),
    ]);

    const { events } = await (await getRecent()).json();

    expect(events.map((e: { name: string }) => e.name)).toEqual(["Old Open", "Tuesday Ladder"]);
    expect(db.event.findMany.mock.calls[0][0].where.OR[1]).toEqual({
      roster: { some: { source: "added", addedAt: { gte: WEEK_AGO } } },
    });
  });

  it("is empty when nothing was recorded", async () => {
    expect(await (await getRecent()).json()).toEqual({ events: [] });
  });
});

describe("search", () => {
  it("ignores case and spaces, and puts the exact name first, even with no Match yet", async () => {
    db.event.findMany
      .mockResolvedValueOnce([{ name: "Big Sat Social" }, { name: "Sat Social" }])
      .mockResolvedValueOnce([eventRow("Sat Social", "user-2", "Alex")]);
    db.match.groupBy
      .mockResolvedValueOnce([{ tag: "Big Sat Social", _count: { id: 5 }, _max: { matchDate: NOW } }])
      .mockResolvedValueOnce([]);

    const { events } = await (await search("  SAT   social")).json();

    expect(db.event.findMany.mock.calls[0][0].where).toEqual({ clubId: "founders-club", nameKey: { contains: "sat social" } });
    expect(events.map((e: { name: string }) => e.name)).toEqual(["Sat Social", "Big Sat Social"]);
    expect(events[0]).toMatchObject({ matches: 0, lastMatchAt: null, madeBy: "Alex" });
  });

  it("finds nothing for a blank search", async () => {
    expect(await (await search("  ")).json()).toEqual({ events: [] });
    expect(db.event.findMany).not.toHaveBeenCalled();
  });
});

describe("creating an Event", () => {
  let events: ReturnType<typeof fakeEvents>;
  beforeEach(() => {
    events = fakeEvents([{ id: "e1", name: "Sat Social", nameKey: "sat social", createdByUserId: "user-2" }]);
    db.event.findUnique.mockImplementation(events.table.findUnique);
    db.event.createMany.mockImplementation(events.table.createMany);
  });

  it("lets any Account create one, tidying its spaces", async () => {
    const res = await create({ name: "  Winter   Cup " });
    expect(await res.json()).toEqual({ event: "Winter Cup" });
    expect(events.rows[1]).toMatchObject({ name: "Winter Cup", nameKey: "winter cup", createdByUserId: ME });
  });

  it("creates it in the open Club (#81)", async () => {
    await create({ name: "Winter Cup" });
    expect(events.rows[1]?.clubId).toBe("founders-club");
  });

  it("refuses a name another Club's Event has, ignoring case and spaces (#81)", async () => {
    events.rows.push({ id: "e9", name: "Harbour Cup", nameKey: "harbour cup", createdByUserId: "user-2", clubId: "club-harbour" });
    const res = await create({ name: "harbour  CUP" });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: "tag_taken",
      message: "Another Club already has an Event called “harbour CUP”. Choose another name.",
    });
    expect(events.rows).toHaveLength(2);
  });

  it("answers with the existing Event when the name is taken, ignoring case and spaces", async () => {
    expect(await (await create({ name: "sat  SOCIAL" })).json()).toEqual({ event: "Sat Social" });
    expect(events.rows).toHaveLength(1);
  });

  it("asks an Account in no Club to record its first Match first, and creates nothing (#83)", async () => {
    db.user.findUnique.mockResolvedValue({ displayName: "Sam" });
    const res = await create({ name: "Winter Cup" });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "no_club", message: "Record your first Match to start your Club." });
    expect(events.rows).toHaveLength(1);
  });

  it.each([[{}], [{ name: "   " }], [{ name: 7 }], [null]])("refuses %j", async (body) => {
    expect((await create(body)).status).toBe(400);
  });
});

describe("deleting an unused Event", () => {
  let events: ReturnType<typeof fakeEvents>;
  const del = (name: string) =>
    DELETE(new NextRequest(`http://localhost/api/events?name=${encodeURIComponent(name)}`, { method: "DELETE" }));

  beforeEach(() => {
    events = fakeEvents([
      { id: "e1", name: "Sat Socail", nameKey: "sat socail", createdByUserId: ME },
      { id: "e2", name: "Tuesday Ladder", nameKey: "tuesday ladder", createdByUserId: "user-2" },
    ]);
    db.event.findUnique.mockImplementation(events.table.findUnique);
    db.event.delete.mockImplementation(events.table.delete);
    db.match.count.mockResolvedValue(0);
    db.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn(db));
  });
  const names = () => events.rows.map((e) => e.name);

  it("deletes one this Account created that has no Match, not counting Void ones", async () => {
    expect((await del("Sat Socail")).status).toBe(200);
    expect(names()).toEqual(["Tuesday Ladder"]);
    expect(db.match.count).toHaveBeenCalledWith({ where: { clubId: "founders-club", tag: "Sat Socail", voidedAt: null } });
  });

  it("refuses once it has a Match", async () => {
    db.match.count.mockResolvedValue(1);
    expect((await del("Sat Socail")).status).toBe(409);
    expect(names()).toHaveLength(2);
  });

  it("refuses someone else's, even for an Admin", async () => {
    jest.mocked(getServerSession).mockResolvedValue({ user: { id: ME, role: "admin" } } as never);
    expect((await del("Tuesday Ladder")).status).toBe(403);
    expect(names()).toHaveLength(2);
  });

  it("says when it doesn't exist", async () => {
    expect((await del("Nowhere Open")).status).toBe(404);
  });

  it("treats another Club's Event as not there, even one this Account created (#81)", async () => {
    events.rows.push({ id: "e9", name: "Harbour Cup", nameKey: "harbour cup", createdByUserId: ME, clubId: "club-harbour" });
    expect((await del("Harbour Cup")).status).toBe(404);
    expect(names()).toContain("Harbour Cup");
  });

  it("needs an Account", async () => {
    jest.mocked(getServerSession).mockResolvedValue(null);
    expect((await del("Sat Socail")).status).toBe(401);
    expect(names()).toHaveLength(2);
  });
});
