/**
 * POST /api/matches/read (#41): typed results become draft Matches with the
 * right Players. The wording rules are in lib/reading/read-round.test.ts.
 * Every name is made up.
 */

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/db", () => ({
  prisma: {
    user: { findUnique: jest.fn() },
    match: { findMany: jest.fn() },
    rosterEntry: { findMany: jest.fn() },
    player: { findMany: jest.fn() },
  },
}));

import { NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { clubRoleTable, type HeldRole } from "@/lib/testing/club-role-table";
import type { ReadMatch } from "@/lib/enter/review";
import { POST } from "./route";

const NOW = new Date("2026-04-01T16:00:00.000Z");
const ME = { kind: "me", name: "Alex" };
const TEXT = "me & blake beat casey & devon 11-7";
const person = (name: string) => ({ kind: "player", id: `id-${name}`, name });
const is = (written: string, player: object) => ({ written, player, unsure: false, guesses: [] });

let roster: string[];
let recent: string[];
/** Everyone else in the Club whose exact name may be typed. */
let club: string[];
const QUINN_PLAYED = new Date("2025-03-04T01:00:00.000Z");

const entry = (displayName: string) => ({
  source: "manual",
  player: { id: `id-${displayName}`, displayName, userId: displayName === "Alex" ? "user-me" : null },
});
const played = (...names: string[]) => ({
  participants: names.map((displayName) => ({ player: { id: `id-${displayName}`, displayName, deletedAt: null } })),
});

async function read(body: unknown = { text: TEXT, event: "Sat Social" }) {
  const res = await POST(new NextRequest("http://localhost/api/matches/read", { method: "POST", body: JSON.stringify(body) }));
  const data = (await res.json()) as { matches: ReadMatch[]; recorder: unknown; error?: string; message?: string };
  return { status: res.status, ...data };
}
/** The first name read when this is typed first. */
const nameRead = async (written: string) =>
  (await read({ text: `${written} & blake beat casey & devon 11-7`, event: "Sat Social" })).matches[0]!.names[0];

/** The Recorder's Club roles (#77): none unless a test gives one. */
let roles: HeldRole[];

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(NOW);
  roles = [];
  Object.assign(prisma, { clubRole: clubRoleTable(roles) });
  jest.spyOn(console, "error").mockImplementation(() => {});
  roster = ["Blake", "Casey", "Devon"];
  recent = ["Alex", "Blake", "Emery", "Finley Hart"];
  club = [];
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: "user-me", role: "user" } } as never);
  jest.mocked(prisma.user.findUnique).mockReset().mockResolvedValue({
    displayName: "Alex Account",
    player: { id: "id-Alex", displayName: "Alex", deletedAt: null },
    clubRoles: [{ clubId: "founders-club" }],
  } as never);
  jest.mocked(prisma.rosterEntry.findMany).mockReset().mockImplementation((async () => roster.map(entry)) as never);
  jest.mocked(prisma.match.findMany).mockReset().mockImplementation((async () => [played(...recent)]) as never);
  jest.mocked(prisma.player.findMany).mockReset().mockImplementation((async () =>
    club.map((displayName) => ({
      id: `id-${displayName}`,
      displayName,
      matchParticipants: displayName === "Quinn" ? [{ match: { matchDate: QUINN_PLAYED, tag: "Tuesday Ladder" } }] : [],
    }))) as never);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it("reads every line into a draft Match, with “me” as the Recorder", async () => {
  const text = `${TEXT}\nEmery & finley lost to Blake & Casey 11-9 #other`;
  expect(await read({ text, event: "Sat Social" })).toEqual({
    status: 200,
    recorder: { playerId: "id-Alex", name: "Alex", canRecordForOthers: false },
    matches: [
      {
        names: [is("me", ME), is("blake", person("Blake")), is("casey", person("Casey")), is("devon", person("Devon"))],
        scores: [11, 7],
      },
      {
        names: [
          is("Emery", person("Emery")),
          is("finley", person("Finley Hart")),
          is("Blake", person("Blake")),
          is("Casey", person("Casey")),
        ],
        scores: [9, 11],
      },
    ],
  });
});

it("says whether the Account may record for others: an Admin or Scorekeeper of the Club", async () => {
  roles.push({ userId: "user-me", role: "scorekeeper" });
  jest.mocked(prisma.user.findUnique).mockResolvedValue({ displayName: "Alex", player: null, clubRoles: [{ clubId: "founders-club" }] } as never);
  expect((await read()).recorder).toEqual({ playerId: null, name: "Alex", canRecordForOthers: true });
});

describe("the Players a first name can mean", () => {
  it("are the Event's Roster and the last 30 days: played with, or recorded", async () => {
    await read();
    expect(prisma.match.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          clubId: "founders-club",
          voidedAt: null,
          matchDate: { gte: new Date("2026-03-02T16:00:00.000Z") },
          OR: [{ participants: { some: { playerId: "id-Alex" } } }, { enteredByUserId: "user-me" }],
        },
      }),
    );
  });

  it("has no Roster with No Event", async () => {
    const { matches } = await read({ text: TEXT, event: null });
    expect(prisma.rosterEntry.findMany).not.toHaveBeenCalled();
    expect(matches[0]!.names[2]).toEqual({ written: "casey", player: null, unsure: false, guesses: [] });
  });

  it("asks when two share it", async () => {
    roster = ["Blake", "Casey", "Devon", "Jordan Kay", "Jordan Park"];
    expect(await nameRead("jordan")).toEqual({
      written: "jordan",
      player: null,
      unsure: true,
      guesses: [person("Jordan Kay"), person("Jordan Park")],
    });
  });
});

it("offers anyone in the Club with the exact name and their latest Match, choosing nobody", async () => {
  club = ["Quinn"];
  expect(await nameRead("quinn")).toEqual({
    written: "quinn",
    player: null,
    unsure: true,
    guesses: [person("Quinn")],
    outside: { "id-Quinn": { at: QUINN_PLAYED.toISOString(), event: "Tuesday Ladder" } },
  });
  const search = jest.mocked(prisma.player.findMany).mock.lastCall![0] as never as { where: unknown; select: { matchParticipants: unknown } };
  expect(search.where).toEqual({
    deletedAt: null,
    clubMemberships: { some: { clubId: "founders-club", leftAt: null } },
    OR: [{ displayName: { equals: "quinn", mode: "insensitive" } }],
  });
  expect(search.select.matchParticipants).toMatchObject({ where: { match: { clubId: "founders-club", voidedAt: null } }, take: 1 });

  club = ["Quinn", "QUINN"];
  expect(await nameRead("quinn")).toMatchObject({
    player: null,
    unsure: true,
    guesses: [person("Quinn"), person("QUINN")],
    outside: { "id-QUINN": null },
  });
});

it("knows the Players of the open Club's Matches, and looks for exact names among its Members only (#80)", async () => {
  jest.mocked(prisma.user.findUnique).mockResolvedValue({
    displayName: "Alex",
    player: { id: "id-Alex", displayName: "Alex", deletedAt: null },
    openClubId: "club-harbour",
    vectorTeamSince: new Date("2026-01-01"),
  } as never);
  club = ["Quinn"];
  await nameRead("quinn");
  const recent = jest.mocked(prisma.match.findMany).mock.calls[0]![0] as never as { where: { clubId: string } };
  expect(recent.where.clubId).toBe("club-harbour");
  const search = jest.mocked(prisma.player.findMany).mock.lastCall![0] as never as { where: { clubMemberships: unknown } };
  expect(search.where.clubMemberships).toEqual({ some: { clubId: "club-harbour", leftAt: null } });
});

it("doesn't search the Club when everyone is listed", async () => {
  await read();
  expect(prisma.player.findMany).not.toHaveBeenCalled();
});

it.each([
  ["no Match", { text: "nice weather" }, 422, "unreadable", /Couldn't find a match verb/],
  ["one bad line", { text: `${TEXT}\nblake beat casey 11-7` }, 422, "unreadable", /^Line 2: /],
  ["more Matches than a batch holds", { text: Array(51).fill(TEXT).join("\n") }, 422, "too_many", /more than 50/],
  ["nothing", { event: null }, 400, "invalid_request", /at least one Match/],
  ["only spaces", { text: "  " }, 400, "invalid_request", /at least one Match/],
  ["more than 5,000 characters", { text: "a".repeat(5001) }, 400, "too_long", /too long/],
])("refuses %s, saying why", async (_what, body, status, error, message) => {
  expect(await read(body)).toMatchObject({ status, error, message: expect.stringMatching(message) });
  expect(prisma.user.findUnique).not.toHaveBeenCalled();
});

it("needs a session", async () => {
  jest.mocked(getServerSession).mockResolvedValue(null);
  expect((await read()).status).toBe(401);
});

it("says so when something fails", async () => {
  jest.mocked(prisma.match.findMany).mockRejectedValue(new Error("boom"));
  expect(await read()).toMatchObject({ status: 500, error: "failed" });
});
