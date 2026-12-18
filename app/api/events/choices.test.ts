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
  event: { findMany: jest.Mock; findUnique: jest.Mock; createMany: jest.Mock; delete: jest.Mock };
  match: { findMany: jest.Mock; groupBy: jest.Mock; count: jest.Mock };
  $transaction: jest.Mock;
};

beforeEach(() => {
  jest.resetAllMocks();
  jest.useFakeTimers({ now: NOW });
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: ME, role: "user" } } as never);
  db.user.findUnique.mockResolvedValue({ displayName: "Sam" });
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
  const defaultEvent = async () => (await (await getDefault()).json()).event;

  it("is auto-named by the Club Day when nothing was set up, and creates nothing", async () => {
    expect(await defaultEvent()).toBe("12/18 · Sam");
    expect(db.event.createMany).not.toHaveBeenCalled();
  });

  it("is the Event this Account set up most recently this Club Day with no Match", async () => {
    db.event.findMany.mockResolvedValue([{ name: "Played Already" }, { name: "Sat Social" }, { name: "First Try" }]);
    db.match.findMany.mockResolvedValue([{ tag: "Played Already" }]);

    expect(await defaultEvent()).toBe("Sat Social");
    expect(db.event.findMany.mock.calls[0][0]).toMatchObject({
      where: { createdByUserId: ME, createdAt: { gte: MIDNIGHT } }, // not yesterday's
      orderBy: { createdAt: "desc" },
    });
  });

  it("is auto-named again once every Event set up has a Match, Void ones included", async () => {
    db.event.findMany.mockResolvedValue([{ name: "Sat Social" }]);
    db.match.findMany.mockResolvedValue([{ tag: "Sat Social" }]);

    expect(await defaultEvent()).toBe("12/18 · Sam");
    expect(db.match.findMany.mock.calls[0][0].where).toEqual({ tag: { in: ["Sat Social"] } });
  });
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
      { name: "Tuesday Ladder", createdByUserId: "user-2", createdBy: { displayName: "Alex" } },
      { name: "Sat Social", createdByUserId: ME, createdBy: { displayName: "Sam" } },
    ]);

    const { events } = await (await getRecent()).json();

    expect(events).toEqual([
      { name: "Sat Social", matches: 3, matchesToday: 2, lastMatchAt: "2026-12-18T22:00:00.000Z", madeByYou: true, madeBy: "Sam" },
      { name: "Tuesday Ladder", matches: 12, matchesToday: 0, lastMatchAt: "2026-12-15T23:00:00.000Z", madeByYou: false, madeBy: "Alex" },
    ]);
    const [recent, all, today] = db.match.groupBy.mock.calls.map(([args]) => args.where);
    expect(recent).toEqual({ tag: { not: null }, voidedAt: null, matchDate: { gte: WEEK_AGO } });
    expect(all.matchDate).toBeUndefined(); // every Match of the Event, not just this week's
    expect(today.matchDate).toEqual({ gte: MIDNIGHT });
  });

  it("includes this Account's own unused Events, placed by when they were created", async () => {
    db.match.groupBy
      .mockResolvedValueOnce([{ tag: "Tuesday Ladder" }])
      .mockResolvedValueOnce([{ tag: "Tuesday Ladder", _count: { id: 12 }, _max: { matchDate: new Date("2026-12-15T23:00:00.000Z") } }])
      .mockResolvedValueOnce([]);
    db.event.findMany.mockResolvedValueOnce([{ name: "Winter Cup" }]).mockResolvedValueOnce([
      { name: "Tuesday Ladder", createdByUserId: "user-2", createdAt: new Date("2026-01-01T00:00:00.000Z"), createdBy: { displayName: "Alex" } },
      { name: "Winter Cup", createdByUserId: ME, createdAt: new Date("2026-12-17T20:00:00.000Z"), createdBy: { displayName: "Sam" } },
    ]);

    const { events } = await (await getRecent()).json();

    expect(events.map((e: { name: string }) => e.name)).toEqual(["Winter Cup", "Tuesday Ladder"]);
    expect(events[0]).toMatchObject({ matches: 0, lastMatchAt: null, madeByYou: true });
    expect(db.event.findMany.mock.calls[0][0].where).toEqual({ createdByUserId: ME, createdAt: { gte: WEEK_AGO } });
  });

  it("is empty when nothing was recorded", async () => {
    expect(await (await getRecent()).json()).toEqual({ events: [] });
  });
});

describe("search", () => {
  it("ignores case and spaces, and puts the exact name first, even with no Match yet", async () => {
    db.event.findMany
      .mockResolvedValueOnce([{ name: "Big Sat Social" }, { name: "Sat Social" }])
      .mockResolvedValueOnce([{ name: "Sat Social", createdByUserId: "user-2", createdBy: { displayName: "Alex" } }]);
    db.match.groupBy
      .mockResolvedValueOnce([{ tag: "Big Sat Social", _count: { id: 5 }, _max: { matchDate: NOW } }])
      .mockResolvedValueOnce([]);

    const { events } = await (await search("  SAT   social")).json();

    expect(db.event.findMany.mock.calls[0][0].where).toEqual({ nameKey: { contains: "sat social" } });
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

  it("answers with the existing Event when the name is taken, ignoring case and spaces", async () => {
    expect(await (await create({ name: "sat  SOCIAL" })).json()).toEqual({ event: "Sat Social" });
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
    expect(db.match.count).toHaveBeenCalledWith({ where: { tag: "Sat Socail", voidedAt: null } });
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

  it("needs an Account", async () => {
    jest.mocked(getServerSession).mockResolvedValue(null);
    expect((await del("Sat Socail")).status).toBe(401);
    expect(names()).toHaveLength(2);
  });
});
