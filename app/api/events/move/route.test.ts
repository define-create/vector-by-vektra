/**
 * POST /api/events/move (#39): moving the Matches you recorded today to the
 * Event you switch to. The tables are in memory. Every name is made up.
 */

import { NextRequest } from "next/server";

jest.mock("next/cache", () => ({ revalidateTag: jest.fn() }));
jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/db", () => ({ prisma: {} }));

import { revalidateTag } from "next/cache";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { fakeEvents } from "@/lib/services/fake-events";
import { GET, POST } from "./route";

const ME = "user-me";
// 9 pm on Dec 18 in New York, already Dec 19 in UTC.
const NOW = new Date("2026-12-19T02:00:00.000Z");

interface Match {
  id: string;
  clubId: string;
  tag: string | null;
  enteredByUserId: string;
  matchDate: Date;
  voidedAt: Date | null;
  participants: { playerId: string }[];
}
interface Entry {
  eventId: string;
  playerId: string;
  addedByUserId: string;
  source: string;
}

let matches: Match[];
let entries: Entry[];
let events: ReturnType<typeof fakeEvents>;

const match = (id: string, more: Partial<Match> = {}): Match => ({
  id,
  clubId: "founders-club",
  tag: "Sat Social",
  enteredByUserId: ME,
  matchDate: new Date("2026-12-18T22:00:00.000Z"),
  voidedAt: null,
  participants: ["p-sam", "p-jordan", "p-riley", "p-casey"].map((playerId) => ({ playerId })),
  ...more,
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: NOW });
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: ME, role: "user" } } as never);
  events = fakeEvents([
    { id: "sat", name: "Sat Social", nameKey: "sat social", createdByUserId: "user-2" },
    { id: "tue", name: "Tuesday Ladder", nameKey: "tuesday ladder", createdByUserId: "user-2" },
  ]);
  entries = [{ eventId: "tue", playerId: "p-riley", addedByUserId: "user-2", source: "added" }];
  matches = [
    match("mine-1", { matchDate: new Date("2026-12-18T05:00:00.000Z") }), // midnight in New York
    match("mine-2", { participants: ["p-sam", "p-drew", "p-riley", "p-casey"].map((playerId) => ({ playerId })) }),
    match("mine-yesterday", { matchDate: new Date("2026-12-18T04:59:59.000Z") }),
    match("mine-void", { voidedAt: NOW }),
    match("mine-elsewhere", { tag: "Open Play" }),
    match("someone-elses", { enteredByUserId: "user-2" }),
    match("mine-no-event", { tag: null }),
    match("someone-elses-no-event", { tag: null, enteredByUserId: "user-2" }),
    match("mine-in-harbour", { clubId: "club-harbour" }),
  ];

  type Where = { clubId: string; tag: string | null; enteredByUserId: string; matchDate: { gte: Date } };
  const find = ({ where }: { where: Where }) =>
    matches.filter(
      (m) =>
        m.clubId === where.clubId &&
        m.tag === where.tag &&
        m.enteredByUserId === where.enteredByUserId &&
        m.matchDate >= where.matchDate.gte &&
        !m.voidedAt,
    );
  Object.assign(prisma, {
    user: { findUnique: jest.fn(async () => ({ openClubId: null, vectorTeamSince: null, player: { deletedAt: null, clubMemberships: [{ clubId: "founders-club" }] }, clubRoles: [] })) },
    club: { findUnique: jest.fn(async () => ({ name: "Founders Club", timeZone: "America/New_York" })) },
    event: events.table,
    match: {
      count: jest.fn(async (args) => find(args).length),
      findMany: jest.fn(async (args) => find(args)),
      updateMany: jest.fn(async ({ where, data }) => {
        const found = matches.filter((m) => where.id.in.includes(m.id));
        found.forEach((m) => Object.assign(m, data));
        return { count: found.length };
      }),
    },
    rosterEntry: {
      createMany: jest.fn(async ({ data }: { data: Entry[] }) => {
        for (const row of data) {
          if (!entries.some((e) => e.eventId === row.eventId && e.playerId === row.playerId)) entries.push(row);
        }
      }),
    },
    $transaction: jest.fn((fn: (tx: unknown) => unknown) => fn(prisma)),
  });
});
afterEach(() => jest.useRealTimers());

const move = async (body: unknown) => {
  const res = await POST(
    new NextRequest("http://localhost/api/events/move", { method: "POST", body: JSON.stringify(body) }),
  );
  return { status: res.status, body: await res.json() };
};
const count = async (query = "") => {
  const res = await GET(new NextRequest(`http://localhost/api/events/move${query}`));
  return { status: res.status, body: await res.json() };
};
const idsUnder = (tag: string | null) =>
  matches.filter((m) => m.tag === tag && m.clubId === "founders-club").map((m) => m.id);

it("moves only the Matches you recorded this Club Day, and changes only their Event", async () => {
  const before = structuredClone(matches);
  expect(await move({ from: "Sat Social", to: "Tuesday Ladder" })).toEqual({
    status: 200,
    body: { event: "Tuesday Ladder", moved: 2 },
  });

  expect(idsUnder("Tuesday Ladder")).toEqual(["mine-1", "mine-2"]);
  expect(matches).toEqual(before.map((m) => (m.id === "mine-1" || m.id === "mine-2" ? { ...m, tag: "Tuesday Ladder" } : m)));
});

it("counts the same Matches beforehand, under an Event or No Event", async () => {
  expect((await count("?from=sat%20%20SOCIAL")).body).toEqual({ count: 2 });
  expect((await count()).body).toEqual({ count: 1 });

  jest.mocked(getServerSession).mockResolvedValue(null);
  expect((await count()).status).toBe(401);
});

it("moves those recorded with No Event to an Event", async () => {
  expect((await move({ from: null, to: "Tuesday Ladder" })).body).toEqual({ event: "Tuesday Ladder", moved: 1 });
  expect(idsUnder("Tuesday Ladder")).toEqual(["mine-no-event"]);
  expect(idsUnder(null)).toEqual(["someone-elses-no-event"]);
  expect(entries).toHaveLength(4); // Riley was there
});

it("adds their Players to the new Roster as recorded, leaving who's there as they are", async () => {
  await move({ from: "Sat Social", to: "Tuesday Ladder" });
  expect(entries.map((e) => [e.eventId, e.playerId, e.source])).toEqual([
    ["tue", "p-riley", "added"],
    ["tue", "p-sam", "recorded"],
    ["tue", "p-jordan", "recorded"],
    ["tue", "p-casey", "recorded"],
    ["tue", "p-drew", "recorded"],
  ]);
});

it("refreshes every Leaderboard and home screen", async () => {
  await move({ from: "Sat Social", to: "Tuesday Ladder" });
  expect(jest.mocked(revalidateTag).mock.calls).toEqual([
    ["event", "default"],
    ["command-data", "default"],
  ]);
});

it("takes both names in any spelling, and answers with the Event's own", async () => {
  expect((await move({ from: "sat  SOCIAL", to: " tuesday ladder" })).body).toEqual({ event: "Tuesday Ladder", moved: 2 });
  expect(idsUnder("Tuesday Ladder")).toHaveLength(2);
});

it("creates the Event when it's the automatic one, first used now", async () => {
  expect((await move({ from: "Sat Social", to: "12/18 · Sam" })).body.moved).toBe(2);
  expect(events.rows[2]).toMatchObject({ name: "12/18 · Sam", createdByUserId: ME });
  expect(entries.filter((e) => e.eventId === events.rows[2]!.id)).toHaveLength(5);
});

it("moves to No Event without touching a Roster", async () => {
  expect((await move({ from: "Sat Social", to: null })).body).toEqual({ event: null, moved: 2 });
  expect(idsUnder(null)).toEqual(["mine-1", "mine-2", "mine-no-event", "someone-elses-no-event"]);
  expect(entries).toHaveLength(1);
});

it("moves only the open Club's Matches, and leaves another Club's Event alone (#81)", async () => {
  expect((await move({ from: "Sat Social", to: "Tuesday Ladder" })).body.moved).toBe(2);
  expect(matches.find((m) => m.id === "mine-in-harbour")?.tag).toBe("Sat Social");
});

it("refuses a name another Club's Event has, and moves nothing (#81)", async () => {
  events.rows.push({ id: "cup", name: "Harbour Cup", nameKey: "harbour cup", createdByUserId: "user-2", clubId: "club-harbour" });
  expect(await move({ from: "Sat Social", to: "harbour cup" })).toEqual({
    status: 409,
    body: { error: "tag_taken", message: "Another Club already has an Event called “harbour cup”. Choose another name." },
  });
  expect(idsUnder("Sat Social")).toHaveLength(5);
});

it("creates nothing when there's nothing to move", async () => {
  expect((await move({ from: "Open Mic", to: "Winter Cup" })).body).toEqual({ event: "Winter Cup", moved: 0 });
  expect(events.rows).toHaveLength(2);
});

it.each([
  ["no Account", { from: "Sat Social", to: "Tuesday Ladder" }, 401],
  ["no Event to leave", { to: "Tuesday Ladder" }, 400],
  ["no Event to go to", { from: "Sat Social" }, 400],
  ["a blank Event to go to", { from: "Sat Social", to: " " }, 400],
  ["No Event on both sides", { from: null, to: null }, 400],
  ["the same Event", { from: "Sat Social", to: "sat social" }, 400],
  ["a broken body", null, 400],
])("refuses %s and moves nothing", async (what, body, status) => {
  if (what === "no Account") jest.mocked(getServerSession).mockResolvedValue(null);
  expect((await move(body)).status).toBe(status);
  expect(idsUnder("Sat Social")).toHaveLength(5);
  expect(revalidateTag).not.toHaveBeenCalled();
});
