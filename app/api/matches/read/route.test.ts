/**
 * POST /api/matches/read (#41), with the AI model mocked: what it's sent, and
 * how its reply is checked. Every name is made up.
 */

const mockCreate = jest.fn();
jest.mock("@anthropic-ai/sdk", () => {
  const { APIError } = jest.requireActual("@anthropic-ai/sdk");
  const client = jest.fn(() => ({ messages: { create: mockCreate } }));
  return { __esModule: true, default: Object.assign(client, { APIError }) };
});
jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/rate-limit", () => ({ readingLimiter: { limit: jest.fn() } }));
jest.mock("@/lib/db", () => ({
  prisma: {
    user: { findUnique: jest.fn() },
    match: { findMany: jest.fn() },
    rosterEntry: { findMany: jest.fn() },
    player: { findMany: jest.fn() },
  },
}));

import Anthropic from "@anthropic-ai/sdk";
import { NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import type { ReadMatch } from "@/lib/enter/review";
import { readingLimiter } from "@/lib/rate-limit";
import { POST } from "./route";

const NOW = new Date("2026-04-01T16:00:00.000Z");
const ME = { kind: "me", name: "Alex" };
const person = (name: string) => ({ kind: "player", id: `id-${name}`, name });

/** Each call to the model gets its Players under "me", then "1", "2"… in the order sent. */
let roster: string[];
let recent: string[];
let club: string[];

const entry = (displayName: string) => ({
  source: "manual",
  player: { id: `id-${displayName}`, displayName, userId: displayName === "Alex" ? "user-me" : null },
});
const played = (...names: string[]) => ({
  participants: names.map((displayName) => ({ player: { id: `id-${displayName}`, displayName, deletedAt: null } })),
});

const sure = (written: string, id: string) => ({ written, id, sure: true, guesses: [] });
const says = (matches: unknown, more: object = {}) =>
  mockCreate.mockResolvedValue({
    stop_reason: "end_turn",
    content: [{ type: "thinking", thinking: "" }, { type: "text", text: JSON.stringify({ matches, ...more }) }],
  });
const aMatch = (a: unknown, b: unknown, c: unknown, d: unknown, s1: unknown = 11, s2: unknown = 7) => ({
  team1: { player1: a, player2: b, score: s1 },
  team2: { player1: c, player2: d, score: s2 },
});

async function read(body: unknown = { text: "we beat casey and devon with blake 11 7", event: "Sat Social" }) {
  const res = await POST(new NextRequest("http://localhost/api/matches/read", { method: "POST", body: JSON.stringify(body) }));
  const data = (await res.json()) as { matches: ReadMatch[]; recorder: unknown; error?: string; message?: string };
  return { status: res.status, ...data };
}
/** The first name read when the model says this about it. */
async function nameRead(reply: unknown) {
  says([aMatch(reply, sure("Blake", "1"), sure("Casey", "2"), sure("Devon", "3"))]);
  return (await read()).matches[0]!.names[0];
}

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(NOW);
  jest.spyOn(console, "error").mockImplementation(() => {});
  process.env.ANTHROPIC_API_KEY = "test-key";
  roster = ["Blake", "Casey", "Devon"];
  recent = ["Alex", "Blake", "Emery", "Finley"];
  club = [];
  mockCreate.mockReset();
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: "user-me", role: "user" } } as never);
  jest.mocked(readingLimiter.limit).mockReset().mockResolvedValue({ success: true } as never);
  jest.mocked(prisma.user.findUnique).mockResolvedValue({
    displayName: "Alex Account",
    email: "alex@example.invalid",
    scorekeeperSince: null,
    player: { id: "id-Alex", displayName: "Alex", deletedAt: null },
  } as never);
  jest.mocked(prisma.rosterEntry.findMany).mockReset().mockImplementation((async () => roster.map(entry)) as never);
  jest.mocked(prisma.match.findMany).mockReset().mockImplementation((async () => [played(...recent)]) as never);
  jest.mocked(prisma.player.findMany).mockReset().mockImplementation((async () =>
    club.map((displayName) => ({ id: `id-${displayName}`, displayName }))) as never);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("what the AI service is sent", () => {
  it("is the text and the allowed names only: the Recorder, the Roster, then recent Players", async () => {
    says([aMatch(sure("we", "me"), sure("blake", "1"), sure("casey", "2"), sure("devon", "3"))]);
    await read();

    const request = mockCreate.mock.calls[0]![0];
    expect(request.model).toBe("claude-haiku-5-5");
    expect(request.messages).toEqual([
      {
        role: "user",
        content:
          "<players>\nme: Alex\n1: Blake\n2: Casey\n3: Devon\n4: Emery\n5: Finley\n</players>\n\n" +
          "<text>\nwe beat casey and devon with blake 11 7\n</text>",
      },
    ]);
    const sent = JSON.stringify(request);
    for (const secret of ["id-", "user-me", "@", "Sat Social"]) expect(sent).not.toContain(secret);
  });

  it("takes recent Players from the last 30 days: played with, or recorded", async () => {
    says([]);
    await read();
    expect(prisma.match.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          voidedAt: null,
          matchDate: { gte: new Date("2026-03-02T16:00:00.000Z") },
          OR: [{ participants: { some: { playerId: "id-Alex" } } }, { enteredByUserId: "user-me" }],
        },
      }),
    );
  });

  it("has no Roster with No Event", async () => {
    says([]);
    await read({ text: "a round", event: null });
    expect(prisma.rosterEntry.findMany).not.toHaveBeenCalled();
    expect(mockCreate.mock.calls[0]![0].messages[0].content).toContain("me: Alex\n1: Blake\n2: Emery\n3: Finley\n</players>");
  });
});

describe("the reply", () => {
  it("becomes draft Matches, with 'we' as the Recorder's own Player", async () => {
    says([aMatch(sure("we", "me"), sure("blake", "1"), sure("casey", "2"), sure("devon", "3"))]);
    expect(await read()).toEqual({
      status: 200,
      recorder: { playerId: "id-Alex", name: "Alex", canRecordForOthers: false },
      matches: [
        {
          names: [
            { written: "we", player: ME, unsure: false, guesses: [] },
            { written: "blake", player: person("Blake"), unsure: false, guesses: [] },
            { written: "casey", player: person("Casey"), unsure: false, guesses: [] },
            { written: "devon", player: person("Devon"), unsure: false, guesses: [] },
          ],
          scores: [11, 7],
        },
      ],
    });
  });

  it("says whether the Account may record for others", async () => {
    jest.mocked(prisma.user.findUnique).mockResolvedValue({ displayName: "Alex", scorekeeperSince: NOW, player: null } as never);
    says([aMatch({}, {}, {}, {})]);
    expect((await read()).recorder).toEqual({ playerId: null, name: "Alex", canRecordForOthers: true });
  });

  it("makes an id that wasn't sent unknown, and drops such guesses", async () => {
    expect(await nameRead(sure("Gray", "id-Gray"))).toEqual({ written: "Gray", player: null, unsure: false, guesses: [] });
    expect(await nameRead({ written: "Emry", id: "99", sure: true, guesses: ["98", "4"] })).toEqual({
      written: "Emry",
      player: null,
      unsure: false,
      guesses: [person("Emery")],
    });
  });

  it("offers an unsure name first among the guesses", async () => {
    expect(await nameRead({ written: "finn", id: "5", sure: false, guesses: ["4", "5"] })).toEqual({
      written: "finn",
      player: null,
      unsure: true,
      guesses: [person("Finley"), person("Emery")],
    });
  });

  it("never takes a first name two Players share as sure, whatever the model says", async () => {
    roster = ["Blake", "Casey", "Devon", "Jordan K", "Jordan P"];
    const jordan = await nameRead(sure("jordan", "4"));
    expect(jordan).toEqual({ written: "jordan", player: null, unsure: true, guesses: [person("Jordan K"), person("Jordan P")] });
    expect((await nameRead(sure("Jordan P", "5"))).player).toEqual(person("Jordan P"));
  });

  it("puts nobody in a Match whose name isn't in the text", async () => {
    expect(await nameRead(sure("", "4"))).toEqual({ written: "", player: null, unsure: false, guesses: [] });
  });

  it("turns malformed parts into blank fields, not errors", async () => {
    const blank = { written: "", player: null, unsure: false, guesses: [] };
    says([null, "Match 2", { team1: { player1: 7, player2: { written: ["x"] }, score: "11" }, team2: { score: -1 } }, aMatch({}, {}, {}, {}, 11.5, 120)]);
    const { status, matches } = await read();
    expect(status).toBe(200);
    expect(matches).toEqual(Array(4).fill({ names: [blank, blank, blank, blank], scores: [null, null] }));
  });

  it("can't set the Event or the date", async () => {
    const match = aMatch(sure("we", "me"), sure("blake", "1"), sure("casey", "2"), sure("devon", "3"));
    says([{ ...match, event: "Other Event", tag: "other", date: "2020-01-01" }], { event: "Other Event" });
    const body = JSON.stringify(await read({ text: "#other we beat casey and devon with blake", event: "Sat Social" }));
    expect(body).not.toMatch(/other event|"other"|#other|2020/i);
  });

  it("offers a Player of the Club who wasn't sent, instead of calling the name new", async () => {
    club = ["Quinn"];
    expect(await nameRead({ written: "quinn", id: null, sure: false, guesses: [] })).toEqual({
      written: "quinn",
      player: null,
      unsure: true,
      guesses: [person("Quinn")],
    });
  });
});

describe("when it can't be read", () => {
  it.each([
    ["no Matches in it", () => says([]), 422, "no_matches"],
    ["a reply that isn't a list of Matches", () => says("none"), 422, "unreadable"],
    ["a refusal", () => mockCreate.mockResolvedValue({ stop_reason: "refusal", content: [] }), 422, "unreadable"],
    ["a reply cut off", () => mockCreate.mockResolvedValue({ stop_reason: "max_tokens", content: [{ type: "text", text: "{" }] }), 422, "unreadable"],
    ["more Matches than a batch holds", () => says(Array(51).fill(aMatch({}, {}, {}, {}))), 422, "too_many"],
    ["something unexpected", () => mockCreate.mockRejectedValue(new Error("boom")), 500, "failed"],
  ])("says so for %s", async (_what, arrange, status, error) => {
    arrange();
    const answer = await read();
    expect(answer).toMatchObject({ status, error, message: expect.any(String) });
  });

  it("logs a failure of the service without the text or any name", async () => {
    mockCreate.mockRejectedValue(new Anthropic.APIError(529, { text: "casey" }, "casey and devon", new Headers()));
    expect(await read()).toMatchObject({ status: 503, error: "unavailable" });
    expect(JSON.stringify(jest.mocked(console.error).mock.calls)).not.toMatch(/casey|devon/i);
  });

  it("says it isn't set up without an API key", async () => {
    delete process.env.ANTHROPIC_API_KEY;
    expect(await read()).toMatchObject({ status: 503, error: "unavailable" });
    expect(mockCreate).not.toHaveBeenCalled();
  });
});

describe("who may read, and how often", () => {
  it("needs a session", async () => {
    jest.mocked(getServerSession).mockResolvedValue(null);
    expect((await read()).status).toBe(401);
  });

  it.each([
    ["nothing", { event: null }, "invalid_request"],
    ["only spaces", { text: "  " }, "invalid_request"],
    ["more than 5,000 characters", { text: "a".repeat(5001) }, "too_long"],
  ])("refuses %s before using up the limit", async (_what, body, error) => {
    expect(await read(body)).toMatchObject({ status: 400, error });
    expect(readingLimiter.limit).not.toHaveBeenCalled();
  });

  it("is limited per Account, and says when to try again", async () => {
    jest.mocked(readingLimiter.limit).mockResolvedValue({ success: false, reset: NOW.getTime() + 5 * 60_000 } as never);
    expect(await read()).toMatchObject({
      status: 429,
      message: "You’ve sent a lot of text this hour. Please try again in 5 minutes.",
    });
    expect(readingLimiter.limit).toHaveBeenCalledWith("user-me");
    expect(mockCreate).not.toHaveBeenCalled();
  });
});
