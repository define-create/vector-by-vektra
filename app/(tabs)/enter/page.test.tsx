/**
 * Enter Match (#33, #34): the Event and Recording for kept for the Club Day,
 * names filling in order, the score pad, the finished Match, the Saved note or Saved, light/dark
 * kept on the device, the Steps and Tray layouts, and typing a round (#41).
 * Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { cleanup, render, screen, fireEvent, within, waitFor } from "@testing-library/react";
import { autoEventName } from "@/lib/auto-event-name";
import { clubDayKey } from "@/lib/time/club-day";
import { nameKey } from "@/lib/name-key";
import EnterPage from "./page";

const mockRefresh = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ push: jest.fn(), refresh: mockRefresh }) }));

jest.mock("qrcode", () => ({
  __esModule: true,
  default: { toString: jest.fn(async (url: string) => `<svg data-url="${url}"></svg>`) },
}));

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

/** Whether Sam is a Guest (#60), and signing the phone in to an Account (#63). */
let mockGuest = false;
const mockSignIn = jest.fn();
const mockUpdate = jest.fn();
jest.mock("next-auth/react", () => ({
  useSession: () => ({
    data: { user: { name: "Sam", role: "user", guest: mockGuest } },
    status: "authenticated",
    update: mockUpdate,
  }),
  signIn: (...args: unknown[]) => mockSignIn(...args),
}));

const players = (...names: string[]) =>
  names.map((name) => ({ id: `id-${name}`, displayName: name, rating: 1000, claimed: true, matchCount: 20 }));

/** Everyone in the Club, for the name search. */
const CLUB = players("Jordan", "Riley", "Casey", "Morgan", "Taylor", "Avery", "Quinn", "Drew");

/** The server says who may record for Others: Admins and Scorekeepers (app/api/players/recent/route.test.ts). */
let recentReply: {
  players: ReturnType<typeof players>;
  canRecordForOthers: boolean;
  othersPlayers?: ReturnType<typeof players>;
  /** A New Player starts on Court with no layout picked (#151). */
  newPlayer?: boolean;
};
let defaultReply: () => Promise<Response>;
let recentEventsReply: () => Promise<Response>;
let createReply: (name: string) => Promise<Response>;
let deleteReply: (name: string) => Promise<Response>;

/** How many Matches you recorded today under each Event ("" for No Event), and the answer to moving them. */
let yourMatches: Record<string, number>;
/** Today's Matches under each Event ("" for No Event), newest first (app/api/matches/today/route.test.ts); made up from yourMatches if not given. */
let todays: Record<string, { id: string; result: string; recordedAt: string }[]>;
const todaysUnder = (event: string) =>
  todays[event] ??
  Array.from({ length: yourMatches[event] ?? 0 }, (_, i) => ({ id: `today-${i}`, result: `Sam & Jordan beat Riley & Casey 11–${i}`, recordedAt: new Date().toISOString() }));
let moveReply: (body: { from: string; to: string | null }) => Promise<Response>;

/** Each Event's Roster, as the server keeps it. */
let rosters: Record<string, { id: string; displayName: string; recorded: boolean; you: boolean }[]>;
const onRoster = (displayName: string, more: object = {}) => ({
  id: `id-${displayName}`,
  displayName,
  recorded: false,
  you: false,
  ...more,
});

function rosterReply(url: string, init?: RequestInit) {
  const params = new URL(url, "http://localhost").searchParams;
  const event = params.get("event") ?? "";
  if (init?.method === "DELETE") {
    rosters[event] = rosters[event]!.filter((p) => p.id !== params.get("playerId"));
    return reply(200, { players: rosters[event] });
  }
  if (init?.method === "POST") {
    const body = JSON.parse(init.body as string) as {
      event: string;
      playerIds?: string[];
      newNames?: { name: string }[];
      copyFrom?: string;
    };
    rosters[body.event] = [
      ...(rosters[body.event] ?? []),
      ...(body.playerIds ?? []).map((id) => onRoster(id.replace("id-", ""))),
      ...(body.newNames ?? []).map((n) => onRoster(n.name)),
      ...(body.copyFrom ? rosters[body.copyFrom]! : []),
    ];
    return reply(200, { players: rosters[body.event] });
  }
  return reply(200, { players: rosters[event] ?? [] });
}

const anEvent = (name: string, more: object = {}) => ({
  name,
  matches: 5,
  matchesToday: 0,
  lastMatchAt: new Date().toISOString(),
  madeByYou: false,
  madeBy: "Alex",
  roster: [] as string[],
  ...more,
});

/** Every Event in the Club, for the Event search. */
const EVENTS = [anEvent("Sat Social"), anEvent("Tuesday Ladder"), anEvent("Spring Open", { matches: 0, lastMatchAt: null, madeByYou: true })];
let matchesReply: () => Promise<Response>;
/** What the reading of a typed round answers (app/api/matches/read/route.test.ts). */
let readReply: () => Promise<Response>;
/** Adding an email to a Guest (app/api/account/email/route.test.ts). */
let addEmailReply: (body: { email: string; code: string }) => Promise<Response>;
/** The duplicate check of the review's cards (app/api/matches/check/route.test.ts). */
let checkReply: (body: { event: string | null; matches: object[] }) => Promise<Response>;
/** Creating an Invite (app/api/invite/route.test.ts). */
let inviteReply: (body: { playerId: string }) => Promise<Response>;
/** Undo (app/api/matches/undo/route.ts, lib/services/undo.test.ts). */
let undoReply: (body: { matchIds: string[] }) => Promise<Response>;

function reply(status: number, body: unknown) {
  return Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) } as unknown as Response);
}

beforeEach(() => {
  window.localStorage.clear();
  mockGuest = false;
  mockSignIn.mockReset().mockResolvedValue({ ok: true, error: null });
  addEmailReply = () =>
    reply(200, { outcome: "added", message: "Your email is added. Sign in with it on any phone or computer.", signInToken: "tok-1" });
  recentReply = {
    players: players("Jordan", "Riley", "Casey", "Morgan"),
    canRecordForOthers: false,
    othersPlayers: players("Avery", "Quinn", "Drew", "Taylor"),
  };
  defaultReply = () => reply(200, { event: autoEvent() });
  recentEventsReply = () =>
    reply(200, {
      events: [anEvent("Sat Social", { matches: 12, matchesToday: 3 }), anEvent("Tuesday Ladder", { matches: 1, madeByYou: true })],
    });
  createReply = (name) => reply(200, { event: name });
  deleteReply = () => reply(200, { ok: true });
  rosters = {};
  yourMatches = {};
  todays = {};
  moveReply = ({ to }) => reply(200, { event: to, moved: 2 });
  checkReply = () => reply(200, { duplicates: [] });
  inviteReply = ({ playerId }) => reply(200, { token: `tok-${playerId}` });
  undoReply = () => reply(500, { error: "undo_failed" });
  matchesReply = () => reply(201, { ok: true, eventMatchesToday: 4, matches: [{ id: "m1" }] });
  global.fetch = jest.fn((url: string, init?: RequestInit) => {
    if (url.startsWith("/api/players/recent")) return reply(200, recentReply);
    if (url.startsWith("/api/events/roster")) return rosterReply(url, init);
    if (url === "/api/events/default") return defaultReply();
    if (url === "/api/events/recent") return recentEventsReply();
    if (url === "/api/events/move" && init?.method === "POST") return moveReply(JSON.parse(init.body as string));
    if (url.startsWith("/api/matches/today")) {
      return reply(200, { matches: todaysUnder(new URL(url, "http://localhost").searchParams.get("event") ?? "") });
    }
    if (url.startsWith("/api/events/search")) {
      const q = decodeURIComponent(url.split("q=")[1] ?? "").toLowerCase();
      return reply(200, { events: EVENTS.filter((e) => e.name.toLowerCase().includes(q)) });
    }
    if (url.startsWith("/api/events?name=") && init?.method === "DELETE") return deleteReply(decodeURIComponent(url.split("name=")[1]!));
    if (url === "/api/events") return createReply(JSON.parse(init!.body as string).name);
    if (url.startsWith("/api/players/search")) {
      const q = decodeURIComponent(url.split("q=")[1] ?? "").toLowerCase();
      return reply(200, { players: CLUB.filter((p) => p.displayName.toLowerCase().includes(q)) });
    }
    if (url === "/api/account/email/code") return reply(200, { message: "Check your email." });
    if (url === "/api/account/email") return addEmailReply(JSON.parse(init!.body as string));
    if (url === "/api/matches/read") return readReply();
    if (url === "/api/matches/check") return checkReply(JSON.parse(init!.body as string));
    if (url === "/api/invite") return inviteReply(JSON.parse(init!.body as string));
    if (url === "/api/matches/undo" && init?.method === "POST") return undoReply(JSON.parse(init.body as string));
    if (url.startsWith("/api/matches")) return matchesReply();
    throw new Error(`unexpected fetch ${url}`);
  }) as jest.Mock;
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const tap = async (name: string | RegExp) => fireEvent.click(await screen.findByRole("button", { name }));
/** A score on the pad. 11 is there twice, large and in 0–14, as in the prototype: either one does. */
const tapScore = async (v: string) => fireEvent.click((await screen.findAllByRole("button", { name: v }))[0]!);
const question = () => screen.getByRole("heading", { level: 2 }).textContent;
const summary = () => screen.getByTestId("match-summary").textContent;
const eventButton = () => screen.getByRole("button", { name: /^Event: / });
const screenRoot = () => document.querySelector(".enter-screen") as HTMLElement;

/** The auto-named Event for the mocked user Sam. */
const autoEvent = () => autoEventName(new Date(), "Sam");

const eventSheet = () => screen.getByRole("dialog", { name: "Event" });
const layoutSheet = () => screen.queryByRole("dialog", { name: "Layout" });
/** The Layout button, then a card in the picker (#147). */
async function pickLayout(name: "Steps" | "Tray" | "Court" | "Baseline" | "Courts") {
  await tap(/^Layout: \w+\. Pick a layout$/);
  fireEvent.click(within(layoutSheet()!).getByRole("button", { name }));
}
const openEvents = async () => fireEvent.click(await screen.findByRole("button", { name: /^Event: / }));
const searchEvents = (value: string) =>
  fireEvent.change(screen.getByRole("searchbox", { name: "Find or create an Event" }), { target: { value } });

/** Sam & Jordan vs Riley & Casey, then the scores: in one tap when one Team won 11 to 0–9, otherwise on the pad (#148). */
async function recordMatch(score1 = "11", score2 = "7") {
  for (const name of ["Jordan", "Riley", "Casey"]) await tap(name);
  await enterScores(score1, score2, ["Sam and Jordan", "Riley and Casey"]);
}

/** Both scores, Team 1's first, for the four in the Match: one tap, or "Past 11" then the pad. */
async function enterScores(score1: string, score2: string, teams: [string, string]) {
  const [a, b] = [Number(score1), Number(score2)];
  if (Math.max(a, b) === 11 && Math.min(a, b) <= 9) {
    await tap(`${a > b ? teams[0] : teams[1]} won 11 to ${Math.min(a, b)}`);
  } else {
    await tap("Past 11, or another score");
    await tapScore(score1);
    await tapScore(score2);
  }
}

/** The body of each POST /api/matches. */
function sentBatches() {
  return (global.fetch as jest.Mock).mock.calls
    .filter(([url, init]: [string, RequestInit?]) => url === "/api/matches" && init?.method === "POST")
    .map(([, init]: [string, RequestInit]) => JSON.parse(init.body as string));
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("Steps: names", () => {
  it("asks one question at a time and fills the slots strictly in order", async () => {
    render(<EnterPage />);
    expect(await screen.findByRole("heading", { name: "Who's your partner?" })).toBeInTheDocument();
    expect(summary()).toBe("Sam&?vs?&?");

    await tap("Jordan");
    expect(summary()).toBe("Sam&Jordanvs?&?");
    expect(question()).toBe("Who did you play?");
    expect(screen.getByText("Pick two · first")).toBeInTheDocument();

    await tap("Riley");
    expect(screen.getByText("Pick two · second")).toBeInTheDocument();
    await tap("Casey");
    expect(summary()).toBe("Sam&JordanvsRiley&Casey");
    expect(question()).toBe("Who won? Tap the score");
  });

  it("shows recent Players in the server's order, leaving out anyone in the Match, then 'Search or add'", async () => {
    render(<EnterPage />);
    await screen.findByRole("button", { name: "Jordan" });
    await tap("Riley");

    const grid = screen.getByRole("button", { name: "Search or add" }).parentElement!;
    expect(within(grid).getAllByRole("button").map((b) => b.textContent)).toEqual([
      "Jordan",
      "Casey",
      "Morgan",
      "Search or add",
    ]);
  });

  it("clears a name tapped in the summary and asks for it again", async () => {
    render(<EnterPage />);
    await tap("Jordan");
    await tap("Riley");

    await tap("Clear Jordan");

    expect(question()).toBe("Who's your partner?");
    expect(summary()).toBe("Sam&?vsRiley&?");
    await tap("Casey");
    expect(summary()).toBe("Sam&CaseyvsRiley&?");
  });

  it("never offers to clear the Recorder", async () => {
    render(<EnterPage />);
    await screen.findByRole("button", { name: "Jordan" });
    expect(screen.queryByRole("button", { name: "Clear Sam" })).not.toBeInTheDocument();
  });
});

describe("a first Match with nobody to pick (#100)", () => {
  const nameField = () => screen.findByRole("searchbox", { name: "Type their name" });
  const typeName = async (name: string) => {
    fireEvent.change(await nameField(), { target: { value: name } });
    await tap(`Add “${name}” as a new Player`);
  };

  it.each(["Steps", "Tray"])("opens the name field in each empty place, and three new Players need no sheet (%s)", async (layout) => {
    recentReply = { players: [], canRecordForOthers: false, othersPlayers: [] };
    render(<EnterPage />);
    if (layout === "Tray") await pickLayout("Tray");

    expect(await nameField()).toBeInTheDocument();
    expect(screen.getByText(/Nobody in your Club yet, so type each name once/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Search or add" })).not.toBeInTheDocument();
    await typeName("Zed");
    await typeName("Quill");
    await typeName("Wren");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("searchbox", { name: "Type their name" })).not.toBeInTheDocument();
    if (layout === "Steps") expect(summary()).toBe("Sam&ZedvsQuill&Wren");
    else expect(screen.getByTestId("tray-card")).toHaveTextContent(/Zed.*Quill.*Wren/);
  });

  it("still warns about a look-alike Player first", async () => {
    recentReply = { players: [], canRecordForOthers: false, othersPlayers: [] };
    render(<EnterPage />);
    fireEvent.change(await nameField(), { target: { value: "Jord" } });
    await tap("Add “Jord” as a new Player");
    expect(screen.getByText(/Players with this name already exist/)).toBeInTheDocument();
    await tap(/^Jordan/);
    expect(summary()).toBe("Sam&Jordanvs?&?");
  });

  it("with Recording for Others, opens the field in all four places", async () => {
    recentReply = { players: [], canRecordForOthers: true, othersPlayers: [] };
    render(<EnterPage />);
    await tap("Others");
    for (const name of ["Zed", "Quill", "Wren", "Kit"]) await typeName(name);
    expect(summary()).toBe("Zed&QuillvsWren&Kit");
  });

  it("keeps Search or add, not the field, once a Club's few names are all in the Match", async () => {
    recentReply = { players: players("Jordan"), canRecordForOthers: false, othersPlayers: [] };
    render(<EnterPage />);
    await tap("Jordan");
    expect(await screen.findByRole("button", { name: "Search or add" })).toBeInTheDocument();
    expect(screen.queryByRole("searchbox", { name: "Type their name" })).not.toBeInTheDocument();
  });

  it("doesn't take a failed load for an empty Club", async () => {
    const inner = global.fetch;
    global.fetch = jest.fn((url: string, init?: RequestInit) =>
      url === "/api/players/recent" ? Promise.reject(new Error("offline")) : inner(url, init),
    ) as jest.Mock;
    render(<EnterPage />);
    expect(await screen.findByRole("button", { name: "Search or add" })).toBeInTheDocument();
    expect(screen.queryByRole("searchbox", { name: "Type their name" })).not.toBeInTheDocument();
  });

  it("shows the tiles as today once the Club has names", async () => {
    render(<EnterPage />);
    await screen.findByRole("button", { name: "Jordan" });
    expect(screen.getByRole("button", { name: "Search or add" })).toBeInTheDocument();
    expect(screen.queryByRole("searchbox", { name: "Type their name" })).not.toBeInTheDocument();
  });
});

describe("Search or add", () => {
  it("adds a Player from the Club", async () => {
    render(<EnterPage />);
    await tap("Search or add");
    fireEvent.change(screen.getByRole("searchbox", { name: "Search or add a Player" }), { target: { value: "tay" } });
    fireEvent.click(await within(screen.getByRole("dialog")).findByRole("button", { name: /^Taylor/ }));

    expect(summary()).toBe("Sam&Taylorvs?&?");
  });

  it("adds a new Player in one tap, with no second confirmation (#99)", async () => {
    render(<EnterPage />);
    await tap("Search or add");
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Zed" } });
    await tap("Add “Zed” as a new Player");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(summary()).toBe("Sam&Zedvs?&?");
  });

  it("warns about look-alike Players first", async () => {
    render(<EnterPage />);
    await tap("Search or add");
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Jord" } });
    await tap("Add “Jord” as a new Player");

    const sheet = screen.getByRole("dialog", { name: "Find a Player" });
    expect(within(sheet).getByText(/Players with this name already exist/)).toBeInTheDocument();
    fireEvent.click(within(sheet).getByRole("button", { name: /^Jordan/ }));
    expect(summary()).toBe("Sam&Jordanvs?&?");
  });

  it("sends a confirmed new name as confirmed", async () => {
    render(<EnterPage />);
    await tap("Search or add");
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Zed" } });
    await tap("Add “Zed” as a new Player");
    await tap("Riley");
    await tap("Casey");
    await tap("Sam and Zed won 11 to 7");
    await tap("Save Match");
    await screen.findByTestId("saved-note");

    expect(sentBatches()[0].matches[0].team1).toEqual([{ me: true }, { name: "Zed", confirmed: true }]);
  });
});

describe("today's score pad, after 'Past 11, or another score' (#148)", () => {
  it("takes each score in one tap, Team 1 first", async () => {
    render(<EnterPage />);
    for (const name of ["Jordan", "Riley", "Casey"]) await tap(name);
    await tap("Past 11, or another score");

    await tapScore("11");
    expect(question()).toBe("What did Riley & Casey score?");
    expect(screen.getByText(/Sam & Jordan scored 11/)).toBeInTheDocument();
    await tapScore("7");

    expect(screen.getByTestId("team-1")).toHaveTextContent("11");
    expect(screen.getByTestId("team-2")).toHaveTextContent("7");
  });

  it("offers 11, 15, 21 and 0–14, and never a keyboard", async () => {
    render(<EnterPage />);
    for (const name of ["Jordan", "Riley", "Casey"]) await tap(name);
    await tap("Past 11, or another score");

    for (const v of ["11", "15", "21", "Other", ...Array.from({ length: 15 }, (_, i) => String(i))]) {
      expect(screen.getAllByRole("button", { name: v }).length).toBeGreaterThan(0);
    }
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("spinbutton")).not.toBeInTheDocument();
  });

  it("'Other' opens an on-screen number pad", async () => {
    render(<EnterPage />);
    for (const name of ["Jordan", "Riley", "Casey"]) await tap(name);
    await tap("Past 11, or another score");
    await tap("Other");

    const pad = screen.getByRole("dialog", { name: "Score for Sam & Jordan" });
    for (const k of ["2", "3"]) fireEvent.click(within(pad).getByRole("button", { name: k }));
    expect(within(pad).getByRole("status")).toHaveTextContent("23");
    fireEvent.click(within(pad).getByRole("button", { name: "OK" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(question()).toBe("What did Riley & Casey score?");
    expect(screen.getByText(/Sam & Jordan scored 23/)).toBeInTheDocument();
  });

  it("goes back to Team 1's score from 'change'", async () => {
    render(<EnterPage />);
    for (const name of ["Jordan", "Riley", "Casey"]) await tap(name);
    await tap("Past 11, or another score");
    await tapScore("11");
    await tap("change");

    expect(question()).toBe("What did Sam & Jordan score?");
  });
});

describe("the score in one tap (#148)", () => {
  const fourIn = async () => {
    for (const name of ["Jordan", "Riley", "Casey"]) await tap(name);
  };
  const oneTapButtons = () => screen.getAllByRole("button", { name: / won 11 to \d$/ });

  it("asks who won, with each Team's scores from 11–0 to 11–9 and never a tie", async () => {
    render(<EnterPage />);
    await fourIn();

    expect(question()).toBe("Who won? Tap the score");
    expect(screen.getByText("Sam & Jordan won")).toBeInTheDocument();
    expect(screen.getByText("Riley & Casey won")).toBeInTheDocument();
    for (const team of ["Sam and Jordan", "Riley and Casey"]) {
      for (let x = 0; x <= 9; x++) {
        expect(screen.getByRole("button", { name: `${team} won 11 to ${x}` })).toHaveTextContent(`11–${x}`);
      }
    }
    expect(oneTapButtons()).toHaveLength(20);
    expect(screen.queryByRole("button", { name: /won 11 to 1[01]$/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Past 11, or another score" })).toBeInTheDocument();
  });

  it("fills in both scores and the winner in one tap, and saves them", async () => {
    render(<EnterPage />);
    await fourIn();
    await tap("Riley and Casey won 11 to 7");

    expect(screen.getByTestId("team-1")).toHaveAttribute("data-result", "lost");
    expect(screen.getByTestId("team-1")).toHaveTextContent("7");
    expect(screen.getByTestId("team-2")).toHaveAttribute("data-result", "won");
    expect(screen.getByTestId("team-2")).toHaveTextContent("11");

    await tap("Save Match");
    await screen.findByTestId("saved-note");
    expect(sentBatches()[0].matches[0].score).toEqual({ team1: 7, team2: 11 });
  });

  it("opens today's score pad from 'Past 11, or another score', and saves the score as it does today", async () => {
    render(<EnterPage />);
    await fourIn();
    await tap("Past 11, or another score");

    expect(question()).toBe("What did Sam & Jordan score?");
    expect(screen.queryByRole("button", { name: /won 11 to/ })).not.toBeInTheDocument();
    await tapScore("12");
    expect(question()).toBe("What did Riley & Casey score?");
    await tapScore("10");

    await tap("Save Match");
    await screen.findByTestId("saved-note");
    expect(sentBatches()[0].matches[0].score).toEqual({ team1: 12, team2: 10 });
  });

  it("brings back the score in one tap when the finished Match's score is tapped", async () => {
    render(<EnterPage />);
    await fourIn();
    await tap("Sam and Jordan won 11 to 4");
    await tap("Change the score of Riley & Casey");

    expect(question()).toBe("Who won? Tap the score");
    expect(screen.queryByTestId("team-1")).not.toBeInTheDocument();
    expect(oneTapButtons()).toHaveLength(20);

    await tap("Past 11, or another score");
    await tapScore("15");
    await tapScore("13");
    await tap("Change the score of Sam & Jordan");
    expect(question()).toBe("Who won? Tap the score");
  });

  it("goes back to the score in one tap when a name changes before any score is in", async () => {
    render(<EnterPage />);
    await fourIn();
    await tap("Past 11, or another score");
    await tap("Clear Casey");
    await tap("Morgan");

    expect(question()).toBe("Who won? Tap the score");
    expect(oneTapButtons()).toHaveLength(20);
  });

  it("starts the next Match with the score in one tap", async () => {
    render(<EnterPage />);
    await fourIn();
    await tap("Past 11, or another score");
    await tapScore("12");
    await tapScore("10");
    await tap("Save Match");
    await tap("Other Players");

    await fourIn();
    expect(question()).toBe("Who won? Tap the score");
  });

  it("has the score tiles, their groups and the dashed button in the mockup's look", async () => {
    render(<EnterPage />);
    await fourIn();

    const tile = screen.getByRole("button", { name: "Sam and Jordan won 11 to 0" });
    for (const c of ["h-11", "rounded-xl", "border-2", "border-(--em-edge)", "bg-(--em-fill)", "text-[17px]", "font-bold"]) {
      expect(tile).toHaveClass(c);
    }
    expect(tile.parentElement).toHaveClass("grid", "grid-cols-5", "gap-1.5");
    expect(screen.getByText("Sam & Jordan won")).toHaveClass("text-[14px]", "font-bold", "text-(--em-sub)");
    expect(screen.getByRole("button", { name: "Past 11, or another score" })).toHaveClass(
      "h-11",
      "rounded-xl",
      "border-2",
      "border-dashed",
      "border-(--em-edge)",
      "text-[16px]",
      "font-bold",
      "text-(--em-act-text)",
    );
  });

  describe("in Tray", () => {
    const trayTeam = (n: 1 | 2) => screen.getByTestId(`tray-team-${n}`);

    it("asks who won in the panel, with the score boxes showing – until the score is in", async () => {
      render(<EnterPage />);
      await pickLayout("Tray");
      await fourIn();

      expect(question()).toBe("Who won? Tap the score");
      expect(oneTapButtons()).toHaveLength(20);
      expect(trayTeam(1)).toHaveTextContent("–");
      expect(trayTeam(2)).toHaveTextContent("–");
      expect(screen.queryByRole("button", { name: /^Score for / })).not.toBeInTheDocument();

      await tap("Sam and Jordan won 11 to 9");
      expect(screen.getByTestId("team-1")).toHaveAttribute("data-result", "won");
      expect(screen.getByTestId("team-2")).toHaveTextContent("9");
    });

    it("opens today's score pad from 'Past 11', with the score boxes picking the Team", async () => {
      render(<EnterPage />);
      await pickLayout("Tray");
      await fourIn();
      await tap("Past 11, or another score");

      expect(question()).toBe("Score for Sam & Jordan");
      await tap("Score for Riley & Casey");
      expect(question()).toBe("Score for Riley & Casey");
    });
  });
});

describe("the finished Match", () => {
  it("tells the winner from the loser, for screen readers too", async () => {
    render(<EnterPage />);
    await recordMatch("9", "11");

    const team1 = screen.getByTestId("team-1");
    const team2 = screen.getByTestId("team-2");
    expect(team1).toHaveAttribute("data-result", "lost");
    expect(within(team1).getByText("Lost")).toBeInTheDocument();
    expect(within(team1).getByText("Sam (you)")).toBeInTheDocument();
    expect(team2).toHaveAttribute("data-result", "won");
    expect(within(team2).getByText("Won")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save Match" })).toBeEnabled();
  });

  it("leaves a tie neutral and disables Save Match", async () => {
    render(<EnterPage />);
    await recordMatch("10", "10");

    expect(screen.getByTestId("team-1")).toHaveAttribute("data-result", "none");
    expect(screen.getByTestId("team-2")).toHaveAttribute("data-result", "none");
    expect(screen.queryByText("Won")).not.toBeInTheDocument();
    expect(screen.getByText("Scores can't be level. Tap a score to change it.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save Match" })).toBeDisabled();
  });

  it("clears a tapped name or score and goes back to that question", async () => {
    render(<EnterPage />);
    await recordMatch();

    await tap("Riley");
    expect(question()).toBe("Who did you play?");
    await tap("Morgan");
    expect(screen.getByTestId("team-2")).toHaveTextContent("Morgan");

    await tap("Change the score of Morgan & Casey");
    expect(question()).toBe("Who won? Tap the score");
  });
});

describe("saving", () => {
  it("sends a batch of one: the Recorder as me, Players by id, the score and the Event", async () => {
    render(<EnterPage />);
    await recordMatch();
    await tap("Save Match");
    await screen.findByTestId("saved-note");

    expect(sentBatches()).toEqual([
      {
        event: autoEvent(),
        // The phone's time zone, for a Club this Match starts (#83).
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        matches: [
          {
            team1: [{ me: true }, { playerId: "id-Jordan" }],
            team2: [{ playerId: "id-Riley" }, { playerId: "id-Casey" }],
            score: { team1: 11, team2: 7 },
            keep: false,
          },
        ],
      },
    ]);
  });

  it("shows Saved with the result, the Event and today's count, then records another under the same Event, after a Guest's first Match", async () => {
    mockGuest = true; // one of the Saved screen's four cases (#150)
    render(<EnterPage />);
    await recordMatch("7", "11");
    await tap("Save Match");

    expect(await screen.findByRole("heading", { name: "Saved" })).toBeInTheDocument();
    expect(screen.getByText("Riley & Casey beat Sam & Jordan 11–7")).toBeInTheDocument();
    expect(screen.getByText(`${autoEvent()} · 4 today`)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Done" })).toHaveAttribute("href", "/command");

    await tap("Record another");
    expect(question()).toBe("Who's your partner?");
    expect(summary()).toBe("Sam&?vs?&?");
    expect(eventButton()).toHaveTextContent(autoEvent());
  });

  it("shows the server's message when the Match is refused", async () => {
    matchesReply = () => reply(422, { error: "invalid_matches", message: "Each Player can be in a Match only once" });
    render(<EnterPage />);
    await recordMatch();
    await tap("Save Match");

    expect(await screen.findByRole("alert")).toHaveTextContent("Each Player can be in a Match only once");
  });

  it("tells a Guest at the limit how many Matches are left today, and that an email keeps them going (#62)", async () => {
    const message =
      "A Guest can record 3 Matches a day, and you've recorded them all today. Add your email to keep going.";
    matchesReply = () => reply(403, { error: "guest_limit", message });
    render(<EnterPage />);
    await recordMatch();
    await tap("Save Match");

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.queryByText("Saved")).not.toBeInTheDocument();
  });

  it("offers a Guest at the limit to add their email (#63)", async () => {
    mockGuest = true;
    matchesReply = () => reply(403, { error: "guest_limit", message: "A Guest can record 3 Matches a day." });
    render(<EnterPage />);
    await recordMatch();
    await tap("Save Match");

    await screen.findByRole("alert");
    await tap("Add your email");
    expect(screen.getByRole("dialog", { name: "Add your email" })).toBeInTheDocument();
  });

  describe("giving a new Player their Invite (#69)", () => {
    const savedWith = (newPlayers: { id: string; displayName: string }[]) => {
      matchesReply = () => reply(201, { ok: true, eventMatchesToday: 4, matches: [{ id: "m1" }], newPlayers });
    };

    it("isn't offered when the Match created no new Player", async () => {
      savedWith([]);
      render(<EnterPage />);
      await recordMatch();
      await tap("Save Match");
      await screen.findByTestId("saved-note");

      expect(screen.queryByRole("button", { name: /their Invite$/ })).not.toBeInTheDocument();
    });

    it("isn't offered to a Guest", async () => {
      mockGuest = true;
      savedWith([{ id: "new-1", displayName: "Harper" }]);
      render(<EnterPage />);
      await recordMatch();
      await tap("Save Match");
      await screen.findByRole("heading", { name: "Saved" });

      expect(screen.queryByRole("button", { name: /their Invite$/ })).not.toBeInTheDocument();
    });

    it("is gone after Other Players (#150)", async () => {
      savedWith([{ id: "new-1", displayName: "Harper" }]);
      render(<EnterPage />);
      await recordMatch();
      await tap("Save Match");
      await tap("Other Players");

      expect(screen.queryByRole("button", { name: /their Invite$/ })).not.toBeInTheDocument();
    });
  });

  it("names who recorded a probable duplicate, and 'Save anyway' sends it marked Keep", async () => {
    matchesReply = () =>
      reply(409, {
        error: "duplicate_match",
        duplicates: [
          { index: 0, existing: { id: "m0", matchDate: new Date().toISOString(), event: "Tuesday Ladder", recordedBy: "Emery", recordedByYou: false } },
        ],
      });
    render(<EnterPage />);
    await recordMatch();
    await tap("Save Match");

    expect(await screen.findByText(/^Emery already recorded this Match today at .+, under Tuesday Ladder\.$/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View existing match" })).toHaveAttribute("href", "/match/m0");
    expect(screen.getByRole("button", { name: "Save Match" })).toBeDisabled();

    await tap("Save anyway");
    await waitFor(() => expect(sentBatches()).toHaveLength(2));
    expect(sentBatches()[1].matches[0].keep).toBe(true);
  });
});

describe("the first Match of an Account in no Club (#83)", () => {
  const LINE = "Does someone in your group already use Vector? Ask them for their link.";
  beforeEach(() => {
    mockRefresh.mockReset();
    defaultReply = () => reply(200, { event: autoEvent(), firstMatch: true });
    matchesReply = () =>
      reply(201, { ok: true, eventMatchesToday: 1, matches: [{ id: "m1" }], clubStarted: { id: "club-new", name: "Sam's games" } });
  });

  it("is titled 'Record your first Match', with one line under the main button", async () => {
    render(<EnterPage />);
    expect(await screen.findByRole("heading", { level: 1, name: "Record your first Match" })).toBeInTheDocument();
    expect(screen.getByText(LINE)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Ask/ })).not.toBeInTheDocument();

    await recordMatch();
    const submit = screen.getByRole("button", { name: "Save Match" });
    expect(submit.compareDocumentPosition(screen.getByText(LINE)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("shows the Club it started on Saved, with its link to share, and refreshes the header", async () => {
    render(<EnterPage />);
    await recordMatch();
    await tap("Save Match");

    expect(await screen.findByText("You started Sam's games.")).toBeInTheDocument();
    // Its Join link, to share (#101).
    expect(screen.getByText(/can join and see their stats/)).toBeInTheDocument();
    expect(mockRefresh).toHaveBeenCalled();
    // The new Admin can open the join link straight away.
    expect(mockUpdate).toHaveBeenCalledWith({ clubSwitched: true });

    defaultReply = () => reply(200, { event: autoEvent() });
    await tap("Record another");
    expect(screen.queryByRole("heading", { name: "Record your first Match" })).not.toBeInTheDocument();
    expect(screen.queryByText(LINE)).not.toBeInTheDocument();
  });

  it("isn't shown to a Member of a Club", async () => {
    defaultReply = () => reply(200, { event: autoEvent() });
    render(<EnterPage />);
    await screen.findByRole("button", { name: "Jordan" });
    expect(screen.queryByRole("heading", { name: "Record your first Match" })).not.toBeInTheDocument();
    expect(screen.queryByText(LINE)).not.toBeInTheDocument();
  });
});

describe("the slides at a New Player's first Done (#102)", () => {
  const slides = () => screen.queryByRole("region", { name: "What comes next" });
  const done = () => fireEvent.click(screen.getByRole("link", { name: "Done" }));
  const saveWith = (more: object) => {
    matchesReply = () => reply(201, { ok: true, eventMatchesToday: 1, matches: [{ id: "m1" }], ...more });
  };
  async function saveAMatch() {
    await recordMatch();
    await tap("Save Match");
    await screen.findByRole("heading", { name: "Saved" });
  }

  it("opens at the first Done: the result and the Club, the Matches left to a Rating, then the Event's Podium", async () => {
    saveWith({ matchesToRating: 4, recorderFirstMatch: true, clubStarted: { id: "club-new", name: "Sam's games" } });
    render(<EnterPage />);
    await saveAMatch();
    done();

    const region = within(slides()!);
    expect(region.getByText("1 of 3")).toBeInTheDocument();
    expect(region.getByRole("heading", { name: "Your first Match is in" })).toBeInTheDocument();
    expect(region.getByText("Sam & Jordan beat Riley & Casey 11–7")).toBeInTheDocument();
    expect(region.getByText("You started Sam's games. Every Match you record adds to it.")).toBeInTheDocument();

    fireEvent.click(region.getByRole("button", { name: "Next" }));
    expect(region.getByText("2 of 3")).toBeInTheDocument();
    expect(region.getByRole("heading", { name: "Four more Matches to your Rating" })).toBeInTheDocument();
    expect(region.getByText("After 5 Matches, Home shows your Rating, your Form, and what's driving them.")).toBeInTheDocument();
    fireEvent.click(region.getByRole("button", { name: "Back" }));
    expect(region.getByText("1 of 3")).toBeInTheDocument();
    fireEvent.click(region.getByRole("button", { name: "Next" }));

    fireEvent.click(region.getByRole("button", { name: "Next" }));
    expect(region.getByRole("heading", { name: "Play an Event, earn a Podium" })).toBeInTheDocument();
    expect(
      region.getByText(`Today's Matches all go under one Event, ${autoEvent()}. See its Leaderboard and Podium in Stats › Events.`),
    ).toBeInTheDocument();
    expect(region.getByRole("link", { name: "Go to Home" })).toHaveAttribute("href", "/command");
  });

  it("counts the Matches left to the Rating from the save's answer", async () => {
    saveWith({ matchesToRating: 1 });
    render(<EnterPage />);
    await saveAMatch();
    done();
    fireEvent.click(within(slides()!).getByRole("button", { name: "Next" }));
    expect(screen.getByRole("heading", { name: "One more Match to your Rating" })).toBeInTheDocument();
  });

  it("is titled 'Your Match is in' when it isn't the Player's first", async () => {
    saveWith({ matchesToRating: 2, recorderFirstMatch: false });
    render(<EnterPage />);
    await saveAMatch();
    done();
    expect(within(slides()!).getByRole("heading", { name: "Your Match is in" })).toBeInTheDocument();
  });

  it("says nothing of a Club the Match didn't start", async () => {
    saveWith({ matchesToRating: 3 });
    render(<EnterPage />);
    await saveAMatch();
    done();
    expect(within(slides()!).queryByText(/You started/)).not.toBeInTheDocument();
  });

  it("never opens from Record another: they wait for the first Done", async () => {
    saveWith({ matchesToRating: 4 });
    render(<EnterPage />);
    await saveAMatch();
    await tap("Record another");
    expect(slides()).not.toBeInTheDocument();
    expect(question()).toBe("Who's your partner?");

    saveWith({ matchesToRating: 3 });
    await saveAMatch();
    done();
    expect(slides()).toBeInTheDocument();
  });

  it("closes at any point to Home, and is seen once on this device: the next save stays on the entry screen (#150)", async () => {
    saveWith({ matchesToRating: 4 });
    const { unmount } = render(<EnterPage />);
    await saveAMatch();
    done();
    expect(within(slides()!).getByRole("link", { name: "Close" })).toHaveAttribute("href", "/command");
    unmount();

    render(<EnterPage />);
    await recordMatch();
    await tap("Save Match");
    await screen.findByTestId("saved-note");
    expect(screen.queryByRole("heading", { name: "Saved" })).not.toBeInTheDocument();
    expect(slides()).not.toBeInTheDocument();
  });

  it("goes back to recording from the last slide", async () => {
    saveWith({ matchesToRating: 4 });
    render(<EnterPage />);
    await saveAMatch();
    done();
    const region = within(slides()!);
    fireEvent.click(region.getByRole("button", { name: "Next" }));
    fireEvent.click(region.getByRole("button", { name: "Next" }));
    fireEvent.click(region.getByRole("button", { name: "Record another Match" }));
    expect(slides()).not.toBeInTheDocument();
    expect(question()).toBe("Who's your partner?");
  });

  it("is never shown to a Player with 5 or more Matches, who stays on the entry screen (#150)", async () => {
    saveWith({ matchesToRating: 0 });
    render(<EnterPage />);
    await recordMatch();
    await tap("Save Match");
    await screen.findByTestId("saved-note");
    expect(screen.queryByRole("link", { name: "Done" })).not.toBeInTheDocument();
    expect(slides()).not.toBeInTheDocument();
  });
});

describe("the Saved screen of a first Match: the Join link (#101)", () => {
  const URL = "https://vector.example/join/abc123";
  const share = jest.fn();
  const writeText = jest.fn();
  const sharedNotes = () =>
    (global.fetch as jest.Mock).mock.calls.filter(([url]: [string]) => url === "/api/admin/club/join-link/shared");

  beforeEach(() => {
    defaultReply = () => reply(200, { event: autoEvent(), firstMatch: true });
    matchesReply = () =>
      reply(201, { ok: true, eventMatchesToday: 1, matches: [{ id: "m1" }], clubStarted: { id: "club-new", name: "Sam's games" } });
    share.mockReset().mockResolvedValue(undefined);
    writeText.mockReset().mockResolvedValue(undefined);
    Object.assign(navigator, { share, clipboard: { writeText } });
    const routes = global.fetch as jest.Mock;
    const others = routes.getMockImplementation()!;
    routes.mockImplementation((url: string, init?: RequestInit) => {
      if (url === "/api/admin/club/join-link/shared") return reply(200, { first: true });
      if (url === "/api/admin/club/join-link") return reply(200, { clubId: "club-new", clubName: "Sam's games", url: URL, shared: false });
      return others(url, init);
    });
  });
  afterEach(() => {
    Object.assign(navigator, { share: undefined, clipboard: undefined });
  });

  async function saveFirstMatch() {
    render(<EnterPage />);
    await recordMatch();
    await tap("Save Match");
    await screen.findByText("You started Sam's games.");
  }

  it("says who the link is for, naming the Players from the Match", async () => {
    await saveFirstMatch();
    expect(
      screen.getByText(
        "So Jordan, Riley and Casey can join and see their stats: let them scan the code on your phone, or send the link to your group chat. They just type their name.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Share its link" })).not.toBeInTheDocument();
  });

  it("shows the Join link's QR code in a panel", async () => {
    await saveFirstMatch();
    expect(screen.queryByRole("img", { name: "QR code for the Join link" })).not.toBeInTheDocument();
    await tap("Show the QR code");
    const qr = await screen.findByRole("img", { name: "QR code for the Join link" });
    expect(decodeURIComponent(qr.getAttribute("src")!)).toContain(`data-url="${URL}"`);
    // Showing it isn't a share.
    expect(sharedNotes()).toHaveLength(0);
  });

  it("sends the link with the phone's share menu, noted once as the Club's share, with no email prompt for a Guest", async () => {
    mockGuest = true;
    await saveFirstMatch();
    await tap("Send the link");
    expect(share).toHaveBeenCalledWith({ title: "Join Sam's games on Vector", url: URL });
    await waitFor(() => expect(sharedNotes()).toHaveLength(1));
    expect(sharedNotes()[0][1]).toEqual({ method: "POST" });

    await tap("Send the link");
    await waitFor(() => expect(share).toHaveBeenCalledTimes(2));
    expect(sharedNotes()).toHaveLength(1);
    expect(screen.queryByText(/doesn.t depend on this phone/)).not.toBeInTheDocument();
  });

  it("isn't noted as a share when the share menu is closed", async () => {
    share.mockRejectedValue(new DOMException("closed", "AbortError"));
    await saveFirstMatch();
    await tap("Send the link");
    await waitFor(() => expect(share).toHaveBeenCalled());
    expect(sharedNotes()).toHaveLength(0);
  });

  it("copies the link where there's no share menu, and says so", async () => {
    Object.assign(navigator, { share: undefined });
    await saveFirstMatch();
    await tap("Send the link");
    expect(writeText).toHaveBeenCalledWith(URL);
    expect(await screen.findByText("Link copied. Paste it in your group chat.")).toBeInTheDocument();
    await waitFor(() => expect(sharedNotes()).toHaveLength(1));
  });

  it("says so when the link can't be copied, and notes no share", async () => {
    Object.assign(navigator, { share: undefined });
    writeText.mockRejectedValue(new Error("denied"));
    await saveFirstMatch();
    await tap("Send the link");
    expect(await screen.findByText("Couldn’t copy the link. Show the QR code instead.")).toBeInTheDocument();
    expect(sharedNotes()).toHaveLength(0);
  });

  it("points to Admin when the Join link doesn't load", async () => {
    const routes = global.fetch as jest.Mock;
    const others = routes.getMockImplementation()!;
    routes.mockImplementation((url: string, init?: RequestInit) =>
      url === "/api/admin/club/join-link" ? reply(500, { error: "down" }) : others(url, init),
    );
    await saveFirstMatch();
    expect(await screen.findByText(/Couldn.t load the Join link/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open it in Admin" })).toHaveAttribute("href", "/admin/join-link");
    expect(screen.queryByRole("button", { name: "Send the link" })).not.toBeInTheDocument();
  });

  it("isn't there when the Match started no Club", async () => {
    defaultReply = () => reply(200, { event: autoEvent() });
    matchesReply = () => reply(201, { ok: true, eventMatchesToday: 1, matches: [{ id: "m1" }] });
    render(<EnterPage />);
    await recordMatch();
    await tap("Save Match");
    await screen.findByTestId("saved-note");
    expect(screen.queryByRole("button", { name: "Send the link" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Show the QR code" })).not.toBeInTheDocument();
  });
});

describe("the Event", () => {
  it("starts as the server's default", async () => {
    defaultReply = () => reply(200, { event: "Fall Classic" });
    render(<EnterPage />);
    await waitFor(() => expect(eventButton()).toHaveTextContent("Fall Classic"));
  });

  it("falls back to the auto-named Event when the default doesn't load", async () => {
    defaultReply = () => reply(500, { error: "down" });
    render(<EnterPage />);
    await waitFor(() => expect(eventButton()).toHaveTextContent(autoEvent()));
  });

  it("can't be submitted under an unknown Event while the default is loading", async () => {
    let answer!: (r: Response) => void;
    defaultReply = () => new Promise((resolve) => (answer = resolve));
    render(<EnterPage />);
    // Found by search, as the name grid waits for the Event.
    for (const name of ["Jordan", "Riley", "Casey"]) {
      await tap("Search or add");
      fireEvent.change(screen.getByRole("searchbox"), { target: { value: name } });
      fireEvent.click(await within(screen.getByRole("dialog")).findByRole("button", { name: new RegExp(name) }));
    }
    await tap("Sam and Jordan won 11 to 7");
    expect(screen.getByRole("button", { name: "Save Match" })).toBeDisabled();

    answer(await reply(200, { event: "Fall Classic" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Save Match" })).toBeEnabled());
  });

  it("is chosen from the sheet and kept for the Club Day", async () => {
    const { unmount } = render(<EnterPage />);
    await openEvents();
    await tap(/^Sat Social/);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(eventButton()).toHaveTextContent("Sat Social");

    unmount(); // closing the app
    render(<EnterPage />);
    await waitFor(() => expect(eventButton()).toHaveTextContent("Sat Social"));
  });

  it("stays No Event once chosen, through a save and closing the app", async () => {
    const { unmount } = render(<EnterPage />);
    await openEvents();
    await tap("No Event");
    expect(eventButton()).toHaveTextContent("No Event");

    matchesReply = () => reply(201, { ok: true, event: null, eventMatchesToday: null, matches: [{ id: "m1" }] });
    await recordMatch();
    await tap("Save Match");
    await screen.findByTestId("saved-note");
    expect(sentBatches()[0].event).toBeNull();
    expect(screen.getByText("No Event")).toBeInTheDocument();

    unmount();
    render(<EnterPage />);
    await waitFor(() => expect(eventButton()).toHaveTextContent("No Event"));
  });

  it("takes the server's spelling of the Event after saving", async () => {
    matchesReply = () => reply(201, { ok: true, event: "Friday Mixer", eventMatchesToday: 9, matches: [{ id: "m1" }] });
    render(<EnterPage />);
    await recordMatch();
    await tap("Save Match");

    await screen.findByTestId("saved-note");
    expect(eventButton()).toHaveTextContent("Friday Mixer");
  });

  it("goes back to the default on a new Club Day", async () => {
    window.localStorage.setItem("vector.enter.event", JSON.stringify({ day: "2020-01-01", value: "Sat Social" }));
    render(<EnterPage />);
    await waitFor(() => expect(eventButton()).toHaveTextContent(autoEvent()));
  });

  it("goes back to the default when the screen was left open overnight", async () => {
    jest.useFakeTimers({ now: new Date("2026-12-18T20:00:00.000Z"), doNotFake: ["setTimeout", "setInterval", "setImmediate", "queueMicrotask"] });
    try {
      render(<EnterPage />);
      await openEvents();
      await tap(/^Sat Social/);

      jest.setSystemTime(new Date("2026-12-19T15:00:00.000Z"));
      fireEvent(document, new Event("visibilitychange"));
      await waitFor(() => expect(eventButton()).toHaveTextContent("12/19 · Sam"));
    } finally {
      jest.useRealTimers();
    }
  });
});

describe("the Event sheet", () => {
  // Each button by its words, or by its name when it is an icon (the round close button).
  const rows = () => within(eventSheet()).getAllByRole("button").map((b) => b.textContent || b.getAttribute("aria-label"));

  it("shows the current Event with today's Matches, then recent Events, then No Event", async () => {
    defaultReply = () => reply(200, { event: "Sat Social" });
    render(<EnterPage />);
    await waitFor(() => expect(eventButton()).toHaveTextContent("Sat Social"));
    await openEvents();
    await screen.findByText("Recent Events");

    expect(rows()).toEqual(["ⓘ", "Close", "Sat Social3 today", "Roster0 Players ›", "Tuesday LadderToday · 1 Match · by you", `${autoEvent()}Automatic`, "No Event"]);
    expect(within(eventSheet()).getByRole("button", { name: /^Sat Social/ })).toHaveAttribute("aria-pressed", "true");
  });

  it("shows an unused default with 0 today, and who made the others", async () => {
    render(<EnterPage />);
    await openEvents();
    await screen.findByText("Recent Events");

    expect(rows().slice(2, 5)).toEqual([`${autoEvent()}0 today`, "Roster0 Players ›", "Sat SocialToday · 12 Matches · by Alex"]);
  });

  it("always offers the automatic Event, so a wrong choice is undone in one tap", async () => {
    window.localStorage.setItem("vector.enter.event", JSON.stringify({ day: clubDayKey(new Date()), value: "Sat Social" }));
    render(<EnterPage />);
    await waitFor(() => expect(eventButton()).toHaveTextContent("Sat Social"));
    await openEvents();
    await tap(`${autoEvent()} Automatic`);

    expect(eventButton()).toHaveTextContent(autoEvent());
  });

  it("offers the server's automatic name, numbered when another Club has it", async () => {
    // Recording in a second Club on the same day: "<day> · Sam" is the other Club's.
    defaultReply = () => reply(200, { event: "Sat Social", automatic: `${autoEvent()} 2` });
    render(<EnterPage />);
    await waitFor(() => expect(eventButton()).toHaveTextContent("Sat Social"));
    await openEvents();
    await tap(`${autoEvent()} 2 Automatic`);

    expect(eventButton()).toHaveTextContent(`${autoEvent()} 2`);
  });

  describe("deleting an unused Event", () => {
    const mistake = anEvent("Sat Socail", { matches: 0, lastMatchAt: null, madeByYou: true });

    /** The mistake is chosen for today, and the sheet is open. */
    async function openWithMistake() {
      let list = [mistake, anEvent("Tuesday Ladder", { madeByYou: true }), anEvent("Open Play", { matches: 0, lastMatchAt: null })];
      recentEventsReply = () => reply(200, { events: list });
      deleteReply = (name) => {
        list = list.filter((e) => e.name !== name);
        return reply(200, { ok: true });
      };
      window.localStorage.setItem("vector.enter.event", JSON.stringify({ day: clubDayKey(new Date()), value: "Sat Socail" }));
      render(<EnterPage />);
      await waitFor(() => expect(eventButton()).toHaveTextContent("Sat Socail"));
      await openEvents();
      await screen.findByText("Recent Events");
    }

    it("asks first, then goes back to the default for the rest of the day", async () => {
      await openWithMistake();
      await tap("Delete Sat Socail");
      expect(screen.getByText("Delete “Sat Socail”? It has no Matches.")).toBeInTheDocument();

      await tap("Delete Event");
      await waitFor(() => expect(eventButton()).toHaveTextContent(autoEvent()));
      expect(within(eventSheet()).queryByText("Sat Socail")).not.toBeInTheDocument();
      expect(window.localStorage.getItem("vector.enter.event")).toBeNull();
    });

    it("keeps it on 'Keep it'", async () => {
      await openWithMistake();
      await tap("Delete Sat Socail");
      await tap("Keep it");
      expect(rows()).toContain("Sat Socail0 today");
    });

    it("isn't offered for an Event with Matches, or someone else's", async () => {
      await openWithMistake();
      expect(screen.getAllByRole("button", { name: /^Delete / })).toHaveLength(1);
    });

    it("shows why it was refused", async () => {
      await openWithMistake();
      deleteReply = () => reply(409, { error: "This Event has Matches now, so it can't be deleted." });
      await tap("Delete Sat Socail");
      await tap("Delete Event");
      expect(await screen.findByRole("alert")).toHaveTextContent("This Event has Matches now, so it can't be deleted.");
      expect(eventButton()).toHaveTextContent("Sat Socail");
    });
  });

  it("finds an Event of any age, and offers it instead of creating it again", async () => {
    render(<EnterPage />);
    await openEvents();
    searchEvents(" spring  OPEN ");
    const row = await screen.findByRole("button", { name: /^Spring Open/ });

    expect(row).toHaveTextContent("No Matches yet · by you");
    expect(screen.queryByRole("button", { name: /Create Event/ })).not.toBeInTheDocument();
    fireEvent.click(row);
    expect(eventButton()).toHaveTextContent("Spring Open");
  });

  it("creates a new Event and chooses it", async () => {
    render(<EnterPage />);
    await openEvents();
    searchEvents(" Winter  Cup ");
    await tap("+ Create Event “Winter Cup”");

    await waitFor(() => expect(eventButton()).toHaveTextContent("Winter Cup"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("chooses the existing Event when someone else created it a moment before", async () => {
    createReply = () => reply(200, { event: "Winter Cup" });
    render(<EnterPage />);
    await openEvents();
    searchEvents("winter cup");
    await tap("+ Create Event “winter cup”");

    await waitFor(() => expect(eventButton()).toHaveTextContent("Winter Cup"));
  });

  it("says so when the Event wasn't created, and keeps the current one", async () => {
    createReply = () => reply(500, { error: "down" });
    render(<EnterPage />);
    await openEvents();
    searchEvents("Winter Cup");
    await tap(/Create Event/);

    expect(await screen.findByRole("alert")).toHaveTextContent("The Event wasn’t created. Please try again.");
    expect(screen.getByRole("button", { name: /Create Event/ })).toBeEnabled();
    expect(eventButton()).toHaveTextContent(autoEvent());
  });

  it("still offers search and No Event when recent Events don't load", async () => {
    recentEventsReply = () => reply(500, { error: "down" });
    render(<EnterPage />);
    await openEvents();

    expect(await screen.findByText("Recent Events didn’t load. You can still search.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "No Event" })).toBeInTheDocument();
  });
});

describe("moving today's Matches when switching Events", () => {
  const OFFER = "Move today’s 2 Matches too?";
  const moves = () =>
    (global.fetch as jest.Mock).mock.calls
      .filter(([url, init]: [string, RequestInit?]) => url === "/api/events/move" && init?.method === "POST")
      .map(([, init]: [string, RequestInit]) => JSON.parse(init.body as string));

  /** The Event sheet, with two Matches recorded today under Sat Social. */
  async function openWithMatches(count = 2) {
    defaultReply = () => reply(200, { event: "Sat Social" });
    yourMatches = { "Sat Social": count };
    render(<EnterPage />);
    await screen.findByRole("button", { name: "Roster" });
    await openEvents();
    await screen.findByText("Recent Events");
  }

  it("offers it with the count, and moves them to the Event chosen", async () => {
    await openWithMatches();
    moveReply = ({ to }) => {
      rosters["Tuesday Ladder"] = [onRoster("Quinn", { recorded: true })];
      return reply(200, { event: to, moved: 2 });
    };
    await tap(/^Tuesday Ladder/);
    expect(screen.getByRole("dialog", { name: OFFER })).toHaveTextContent(
      "You recorded them under “Sat Social”. Moving puts them under “Tuesday Ladder”, and the Players join its Roster. Scores stay the same.",
    );
    expect(moves()).toEqual([]);

    await tap("Move 2 Matches");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(moves()).toEqual([{ from: "Sat Social", to: "Tuesday Ladder" }]);
    expect(eventButton()).toHaveTextContent("Tuesday Ladder");
    expect(await screen.findByRole("button", { name: "Quinn" })).toBeInTheDocument(); // its Roster is read again
  });

  it("switches without moving on 'Leave them there', with no Close beside it", async () => {
    await openWithMatches();
    await tap(/^Tuesday Ladder/);
    expect(screen.queryByRole("button", { name: "Close" })).not.toBeInTheDocument();
    await tap("Leave them there");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(eventButton()).toHaveTextContent("Tuesday Ladder");
    expect(moves()).toEqual([]);
  });

  it("speaks of one Match, and can move it to No Event", async () => {
    await openWithMatches(1);
    await tap("No Event");
    expect(screen.getByRole("dialog", { name: "Move today’s Match too?" })).toHaveTextContent("Moving leaves it with No Event.");
    await tap("Move it");

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(moves()).toEqual([{ from: "Sat Social", to: null }]);
    expect(eventButton()).toHaveTextContent("No Event");
  });

  it("is offered when leaving No Event too", async () => {
    window.localStorage.setItem("vector.enter.event", JSON.stringify({ day: clubDayKey(new Date()), value: null }));
    yourMatches = { "": 2 };
    render(<EnterPage />);
    await openEvents();
    await tap(/^Sat Social/);
    expect(screen.getByRole("dialog", { name: OFFER })).toHaveTextContent("You recorded them with No Event. Moving puts them under “Sat Social”");

    await tap("Move 2 Matches");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(moves()).toEqual([{ from: null, to: "Sat Social" }]);
    expect(eventButton()).toHaveTextContent("Sat Social");
  });

  it("isn't offered when there's nothing to move, or for the Event already chosen", async () => {
    await openWithMatches();
    await tap(/^Sat Social/);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await openEvents();
    await tap(/^Tuesday Ladder/);
    await tap("Leave them there");
    await screen.findByRole("button", { name: "Roster" });
    await openEvents();
    await tap("No Event"); // nothing was recorded under Tuesday Ladder
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("counts a Match saved a moment ago", async () => {
    defaultReply = () => reply(200, { event: "Sat Social" });
    matchesReply = () => reply(201, { ok: true, event: "Sat Social", eventMatchesToday: 1, matches: [{ id: "m1" }] });
    render(<EnterPage />);
    await recordMatch();
    yourMatches = { "Sat Social": 1 };
    await tap("Save Match");
    await tap("Other Players");
    await openEvents();
    await tap("No Event");
    expect(screen.getByRole("dialog", { name: "Move today’s Match too?" })).toBeInTheDocument();
  });

  it("comes before copying a Roster to an Event just created", async () => {
    recentEventsReply = () => reply(200, { events: [anEvent("Tuesday Ladder", { roster: ["Casey", "Drew"] })] });
    await openWithMatches();
    searchEvents("Winter Cup");
    await tap("+ Create Event “Winter Cup”");
    await tap("Move 2 Matches");

    expect(await screen.findByRole("dialog", { name: "Copy a Roster" })).toBeInTheDocument();
    expect(moves()).toEqual([{ from: "Sat Social", to: "Winter Cup" }]);
    await tap("Skip"); // it isn't empty: their Players have joined
    expect(eventButton()).toHaveTextContent("Winter Cup");
  });

  it("says when they weren't moved, and can try again", async () => {
    await openWithMatches();
    const works = moveReply;
    moveReply = () => reply(500, { error: "down" });
    await tap(/^Tuesday Ladder/);
    await tap("Move 2 Matches");
    expect(await screen.findByRole("alert")).toHaveTextContent("The Matches weren’t moved. Please try again.");

    moveReply = works;
    await tap("Move 2 Matches");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});

describe("the Roster", () => {
  const grid = () =>
    within(screen.getByRole("button", { name: "Search or add" }).parentElement!)
      .getAllByRole("button")
      .map((b) => b.textContent);
  const rosterPosts = () =>
    (global.fetch as jest.Mock).mock.calls
      .filter(([url, init]: [string, RequestInit?]) => url === "/api/events/roster" && init?.method === "POST")
      .map(([, init]: [string, RequestInit]) => JSON.parse(init.body as string));
  const openRoster = async () => {
    await openEvents();
    await tap(/^Roster ?\d/);
  };

  beforeEach(() => {
    defaultReply = () => reply(200, { event: "Sat Social" });
    rosters["Sat Social"] = [onRoster("Casey", { recorded: true }), onRoster("Drew"), onRoster("Sam", { you: true })];
  });

  it("comes first in the name grid, then recent Players, without you or anyone twice", async () => {
    render(<EnterPage />);
    await screen.findByRole("button", { name: "Drew" });
    await waitFor(() => expect(grid()).toEqual(["Casey", "Drew", "Jordan", "Riley", "Morgan", "Search or add"]));
  });

  it("comes first in Tray too, and includes you when recording for Others", async () => {
    recentReply.canRecordForOthers = true;
    render(<EnterPage />);
    await pickLayout("Tray");
    await tap("Others");
    await screen.findByRole("button", { name: "Drew" });
    await waitFor(() => expect(grid()).toEqual(["Casey", "Drew", "Sam", "Avery", "Quinn", "Taylor", "Search or add"]));
  });

  it("shows no names until the Roster is known, so they never move under a finger", async () => {
    const answers: (() => void)[] = [];
    const inner = global.fetch;
    global.fetch = jest.fn((url: string, init?: RequestInit) =>
      url.startsWith("/api/events/roster")
        ? new Promise<Response>((resolve) => answers.push(() => resolve(rosterReply(url, init))))
        : inner(url, init),
    ) as jest.Mock;
    render(<EnterPage />);
    await waitFor(() => expect(answers).toHaveLength(1));
    expect(grid()).toEqual(["Search or add"]);

    answers[0]!();
    expect(await screen.findByRole("button", { name: "Casey" })).toBeInTheDocument();
  });

  it("shows recent Players when the Roster doesn't load", async () => {
    const inner = global.fetch;
    global.fetch = jest.fn((url: string, init?: RequestInit) =>
      url.startsWith("/api/events/roster") ? reply(500, { error: "down" }) : inner(url, init),
    ) as jest.Mock;
    render(<EnterPage />);
    await screen.findByRole("button", { name: "Jordan" });
    expect(grid()).toEqual(["Jordan", "Riley", "Casey", "Morgan", "Search or add"]);
  });

  it("is loaded again after a save, with everyone just recorded", async () => {
    render(<EnterPage />);
    await recordMatch();
    rosters["Sat Social"] = [
      ...rosters["Sat Social"]!,
      onRoster("Jordan", { recorded: true }),
      onRoster("Riley", { recorded: true }),
    ];
    matchesReply = () => reply(201, { ok: true, event: "Sat Social", eventMatchesToday: 1, matches: [{ id: "m1" }] });
    await tap("Save Match");
    await tap("Other Players");

    await waitFor(() => expect(grid().slice(0, 4)).toEqual(["Casey", "Drew", "Jordan", "Riley"]));
  });

  it("marks recorded Players with ● in the Event sheet", async () => {
    render(<EnterPage />);
    await openRoster();

    const row = (name: string) => screen.getByRole("button", { name: `Remove ${name}` }).closest("li")!;
    expect(within(row("Casey")).getByRole("img", { name: "Recorded" })).toHaveTextContent("●");
    expect(within(row("Drew")).queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByText("Sat Social · 3 Players")).toBeInTheDocument();
  });

  it.each(["Steps", "Tray"])("opens from the link beside the question in %s, and Back returns to the names", async (layout) => {
    render(<EnterPage />);
    if (layout === "Tray") await pickLayout("Tray");
    await tap("Roster");
    expect(screen.getByRole("dialog", { name: "Roster" })).toHaveTextContent("Sat Social · 3 Players");
    expect(screen.queryByRole("button", { name: "Close" })).not.toBeInTheDocument(); // Back does the same
    await tap("Remove Drew");
    await screen.findByText("Sat Social · 2 Players");
    await tap("Back");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(grid()).toEqual(["Casey", "Jordan", "Riley", "Morgan", "Search or add"]);
  });

  it("has no link for No Event, or once the names are in", async () => {
    render(<EnterPage />);
    await screen.findByRole("button", { name: "Roster" });
    await openEvents();
    await tap("No Event");
    expect(screen.queryByRole("button", { name: "Roster" })).not.toBeInTheDocument();

    await openEvents();
    await tap(/^Sat Social/);
    await screen.findByRole("button", { name: "Roster" });
    for (const name of ["Jordan", "Riley", "Casey"]) await tap(name);
    expect(screen.queryByRole("button", { name: "Roster" })).not.toBeInTheDocument();
  });

  it("removes a Player with ✕, from the name grid too", async () => {
    render(<EnterPage />);
    await openRoster();
    await tap("Remove Drew");
    await screen.findByText("Sat Social · 2 Players");
    await tap("Close");

    expect(grid()).toEqual(["Casey", "Jordan", "Riley", "Morgan", "Search or add"]);
  });

  it("adds several at once: recent Players, a search result and a confirmed new name", async () => {
    render(<EnterPage />);
    await openRoster();
    await tap("+ Add Players");
    const dialog = () => screen.getByRole("dialog", { name: "Add Players" });
    expect(within(dialog()).queryByRole("button", { name: "Casey" })).not.toBeInTheDocument(); // on it already
    fireEvent.click(within(dialog()).getByRole("button", { name: "Jordan" }));

    const search = (value: string) =>
      fireEvent.change(screen.getByRole("searchbox", { name: "Search or add a Player" }), { target: { value } });
    search("tay");
    await tap(/^Taylor/);
    search("Zed");
    await tap("Add “Zed” as a new Player"); // one tap, no second confirmation (#99)

    for (const name of ["Jordan", "Taylor", "Zed"]) {
      expect(within(dialog()).getByRole("button", { name })).toHaveAttribute("aria-pressed", "true");
    }
    await tap("Add 3 Players");

    expect(await screen.findByText("Sat Social · 6 Players")).toBeInTheDocument();
    expect(rosterPosts()).toEqual([
      { event: "Sat Social", playerIds: ["id-Jordan", "id-Taylor"], newNames: [{ name: "Zed", confirmed: true }] },
    ]);
  });

  it("warns about look-alike Players before adding a new name", async () => {
    render(<EnterPage />);
    await openRoster();
    await tap("+ Add Players");
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Jord" } });
    await tap("Add “Jord” as a new Player");
    expect(screen.getByText(/Players with this name already exist/)).toBeInTheDocument();

    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /^Jordan/ }));
    await tap("Add 1 Player");
    await screen.findByText("Sat Social · 4 Players");
    expect(rosterPosts()[0]).toEqual({ event: "Sat Social", playerIds: ["id-Jordan"], newNames: [] });
  });

  it("says why a change failed and keeps the choice", async () => {
    render(<EnterPage />);
    await openRoster();
    await tap("+ Add Players");
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Jordan" }));
    const inner = global.fetch;
    global.fetch = jest.fn((url: string, init?: RequestInit) =>
      init?.method === "POST" ? reply(422, { error: "One of these Players doesn't exist any more" }) : inner(url, init),
    ) as jest.Mock;
    await tap("Add 1 Player");

    expect(await screen.findByRole("alert")).toHaveTextContent("One of these Players doesn't exist any more");
    expect(screen.getByRole("button", { name: "Add 1 Player" })).toBeEnabled();
  });

  describe("copying one", () => {
    beforeEach(() => {
      recentEventsReply = () =>
        reply(200, {
          events: [anEvent("Sat Social", { roster: ["Casey", "Drew", "Sam"] }), anEvent("Tuesday Ladder")],
        });
    });

    it("is offered after creating an Event, in one tap", async () => {
      render(<EnterPage />);
      await openEvents();
      await screen.findByText("Recent Events");
      searchEvents("Winter Cup");
      await tap("+ Create Event “Winter Cup”");

      const dialog = await screen.findByRole("dialog", { name: "Copy a Roster" });
      expect(within(dialog).getAllByRole("button").map((b) => b.textContent)).toEqual([
        "Sat Social3 Players · Casey, Drew, Sam",
        "Start with an empty Roster",
      ]);
      await tap(/^Sat Social/);

      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(eventButton()).toHaveTextContent("Winter Cup");
      expect(rosterPosts()).toEqual([{ event: "Winter Cup", copyFrom: "Sat Social" }]);
      expect(grid().slice(0, 2)).toEqual(["Casey", "Drew"]);
    });

    it("can be skipped, and is offered later while the Roster is empty", async () => {
      render(<EnterPage />);
      await openEvents();
      await screen.findByText("Recent Events");
      searchEvents("Winter Cup");
      await tap("+ Create Event “Winter Cup”");
      await tap("Start with an empty Roster");
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(rosterPosts()).toEqual([]);

      await openRoster();
      await screen.findByText(/^Nobody yet\./);
      await tap("Copy one");
      await tap(/^Sat Social/);
      expect(await screen.findByText("Winter Cup · 3 Players")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Copy one" })).not.toBeInTheDocument();
    });
  });
});

describe("Recording for", () => {
  it("is shown once the server says this Account may, before any name appears", async () => {
    recentReply.canRecordForOthers = true;
    let answer!: () => void;
    const inner = global.fetch;
    global.fetch = jest.fn((url: string, init?: RequestInit) =>
      url.startsWith("/api/players/recent")
        ? new Promise<Response>((resolve) => (answer = () => resolve(reply(200, recentReply))))
        : inner(url, init),
    ) as jest.Mock;
    rosters[autoEvent()] = [onRoster("Drew")];
    window.localStorage.setItem("vector.enter.layout", "steps"); // a pick kept: the screen doesn't wait to choose one (#151)
    render(<EnterPage />);
    await screen.findByRole("button", { name: "Roster" }); // the Roster has loaded
    expect(screen.queryByRole("button", { name: "Drew" })).not.toBeInTheDocument();

    answer();
    expect(await screen.findByRole("button", { name: "Drew" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Recording for" })).toBeInTheDocument();
  });

  it("goes back to Me when the permission was removed, whatever the device kept", async () => {
    window.localStorage.setItem("vector.enter.recordingFor", JSON.stringify({ day: clubDayKey(new Date()), value: "others" }));
    render(<EnterPage />);
    await screen.findByRole("button", { name: "Jordan" });
    expect(summary()).toBe("Sam&?vs?&?");
    expect(screen.queryByRole("group", { name: "Recording for" })).not.toBeInTheDocument();
  });

  it("isn't shown to Players", async () => {
    render(<EnterPage />);
    await screen.findByRole("button", { name: "Jordan" });
    expect(screen.queryByRole("group", { name: "Recording for" })).not.toBeInTheDocument();
  });

  it("with Others, leaves all four slots empty and fills them from the Players they record", async () => {
    recentReply.canRecordForOthers = true;
    render(<EnterPage />);
    await tap("Others");

    expect(summary()).toBe("?&?vs?&?");
    expect(question()).toBe("Who played?");
    for (const name of ["Avery", "Quinn"]) await tap(name);
    expect(question()).toBe("Who did they play?");
    for (const name of ["Drew", "Taylor"]) await tap(name);
    await tap("Avery and Quinn won 11 to 5");
    await tap("Save Match");
    await screen.findByTestId("saved-note");

    const sent = sentBatches()[0].matches[0];
    expect(sent.team1).toEqual([{ playerId: "id-Avery" }, { playerId: "id-Quinn" }]);
    expect(sent.team2).toEqual([{ playerId: "id-Drew" }, { playerId: "id-Taylor" }]);
  });

  it("is kept for the Club Day, and back to Me on a new one", async () => {
    recentReply.canRecordForOthers = true;
    const first = render(<EnterPage />);
    await tap("Others");
    first.unmount();

    const second = render(<EnterPage />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Others" })).toHaveAttribute("aria-pressed", "true"));
    expect(summary()).toBe("?&?vs?&?");
    second.unmount();

    window.localStorage.setItem("vector.enter.recordingFor", JSON.stringify({ day: "2020-01-01", value: "others" }));
    render(<EnterPage />);
    expect(await screen.findByRole("button", { name: "Me" })).toHaveAttribute("aria-pressed", "true");
    expect(summary()).toBe("Sam&?vs?&?");
  });

  it("with Me, puts the Recorder back in the first slot", async () => {
    recentReply.canRecordForOthers = true;
    render(<EnterPage />);
    await tap("Others");
    await tap("Avery");
    await tap("Me");

    expect(summary()).toBe("Sam&?vs?&?");
  });
});

describe("Enter Match's look in Steps and Tray (#145)", () => {
  const LONG = "Alexandrina Featherstonehaugh-Whitmore";
  /** A name tile: filled, with the softer edge, and its name alone, cut short with "…". */
  const expectNameTile = (tile: HTMLElement, name: string) => {
    expect(tile).toHaveClass("min-h-[52px]", "rounded-[14px]", "border-2", "border-(--em-edge)", "bg-(--em-fill)", "text-[17px]", "font-semibold");
    expect(tile).toHaveTextContent(new RegExp(`^${name}$`));
    expect(within(tile).getByText(name)).toHaveClass("truncate");
  };
  const expectSearchTile = (tile: HTMLElement) => {
    expect(tile).toHaveClass("min-h-[52px]", "rounded-[14px]", "border-2", "border-dashed", "border-(--em-edge)", "text-[16px]", "font-bold", "text-(--em-act-text)");
    expect(tile.querySelector("svg")).not.toBeNull();
  };
  const grid = () => screen.getByRole("button", { name: "Search or add" }).parentElement!;

  beforeEach(() => {
    recentReply.players = players("Jordan", LONG, "Riley", "Casey", "Morgan");
  });

  it("gives Steps filled name tiles, two a row and 8px apart, then Search or add", async () => {
    render(<EnterPage />);
    await screen.findByRole("button", { name: "Jordan" });
    expect(grid()).toHaveClass("grid-cols-2", "gap-2");
    expectNameTile(screen.getByRole("button", { name: "Jordan" }), "Jordan");
    expectNameTile(screen.getByRole("button", { name: LONG }), LONG);
    expectSearchTile(screen.getByRole("button", { name: "Search or add" }));
    expect(screen.getByRole("heading", { name: "Who's your partner?" })).toHaveClass("min-[390px]:text-[28px]", "font-extrabold");
    expect(screen.getByRole("button", { name: "Roster" })).toHaveClass("text-[15px]", "font-bold", "text-(--em-act-text)");
    expect(screen.getByTestId("match-summary")).toHaveClass("border-2", "border-(--em-edge)", "bg-(--em-fill)");
  });

  it("gives Tray's card and its panel the same tiles, two a row", async () => {
    render(<EnterPage />);
    await pickLayout("Tray");
    await screen.findByRole("button", { name: LONG });
    expect(screen.getByTestId("tray-card")).toHaveClass("rounded-2xl", "border-2", "border-(--em-edge)", "bg-(--em-fill)");
    expect(screen.getByTestId("tray-team-2")).toHaveClass("border-t-2", "border-(--em-edge)");
    expect(grid()).toHaveClass("grid-cols-2", "gap-2");
    expectNameTile(screen.getByRole("button", { name: LONG }), LONG);
    expectSearchTile(screen.getByRole("button", { name: "Search or add" }));
  });

  it("gives the score pad's numbers the edge and the fill", async () => {
    render(<EnterPage />);
    for (const name of ["Jordan", "Riley", "Casey"]) await tap(name);
    await tap("Past 11, or another score");
    for (const n of ["0", "7", "Other"]) {
      expect(screen.getByRole("button", { name: n })).toHaveClass("border-2", "border-(--em-edge)", "bg-(--em-fill)");
    }
    await tap("Other");
    expect(screen.getByRole("button", { name: "Delete" })).toHaveClass("border-(--em-edge)", "bg-(--em-fill)");
    expect(screen.getByRole("status", { name: "Score" })).toHaveClass("border-(--em-edge)", "bg-(--em-fill)");
  });

  it("shows the finished Match as a block a Team, the score in the won or lost colour, then a 56px Save Match", async () => {
    render(<EnterPage />);
    await recordMatch("11", "7");
    for (const n of [1, 2] as const) {
      expect(screen.getByTestId(`team-${n}`)).toHaveClass("rounded-2xl", "border-2", "border-(--em-edge)", "bg-(--em-fill)", "p-3");
    }
    expect(screen.getByText("Riley").parentElement).toHaveClass("text-[22px]", "font-bold");
    const won = screen.getByRole("button", { name: "Change the score of Sam & Jordan" });
    const lost = screen.getByRole("button", { name: "Change the score of Riley & Casey" });
    expect(won).toHaveClass("w-[84px]", "text-[40px]", "font-extrabold", "bg-(--em-won)", "text-(--em-won-ink)");
    expect(lost).toHaveClass("w-[84px]", "text-[40px]", "font-extrabold", "bg-(--em-lost)", "text-(--em-lost-ink)");
    // The colour shows who won; screen readers hear it.
    expect(screen.queryByText("WON")).not.toBeInTheDocument();
    expect(screen.queryByText("LOST")).not.toBeInTheDocument();
    expect(within(screen.getByTestId("team-1")).getByText("Won")).toHaveClass("sr-only");
    expect(within(screen.getByTestId("team-2")).getByText("Lost")).toHaveClass("sr-only");
    expect(screen.getByText("Tap a name or the score to change it")).toHaveClass("text-[15px]");
    expect(screen.getByRole("button", { name: "Save Match" })).toHaveClass("min-h-14", "rounded-2xl", "text-[19px]", "font-bold");
  });

  it("cuts a long name short with \"…\" in the finished Match, not past the block's edge", async () => {
    render(<EnterPage />);
    for (const name of ["Jordan", LONG, "Casey"]) await tap(name);
    await tap("Sam and Jordan won 11 to 7");
    // A grid item placed at the start is as wide as its words unless it's held to the column.
    expect(screen.getByRole("button", { name: LONG })).toHaveClass("max-w-full", "truncate");
  });
});

describe("Enter Match's top line (#146)", () => {
  const ROUND = ["Today's Matches", "Layout: Steps. Pick a layout", "Type a round", "Switch to light"];
  const todayButton = () => screen.getByRole("button", { name: /Matches? today|Today's Matches/ });
  const todaySheet = () => screen.getByRole("dialog", { name: "Today" });
  const row = (id: string, result: string, recordedAt: string) => ({ id, result, recordedAt });

  it("is one row: the Event, then four round buttons, icons only, each with a name for screen readers", async () => {
    render(<EnterPage />);
    await screen.findByRole("button", { name: "Jordan" });

    const line = eventButton().parentElement!;
    expect(line).toHaveClass("flex", "items-center");
    expect(line).not.toHaveClass("flex-wrap");
    expect(within(line).getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual([
      `Event: ${autoEvent()}. Change Event`,
      ...ROUND,
    ]);
    for (const name of ROUND) {
      const button = screen.getByRole("button", { name });
      expect(button).toHaveTextContent(/^$/); // no words under it, and no count with no Matches today
      expect(button).toHaveClass("h-10", "w-10", "flex-none", "rounded-full", "border-2", "border-(--em-edge)", "bg-(--em-fill)");
      expect(button.querySelector("svg")).toHaveAttribute("width", "20");
    }
    expect(screen.queryByRole("button", { name: "Type or photo a round" })).not.toBeInTheDocument();
  });

  it("shows the Event with a map-pin and a chevron, in 15px semibold, cut short with … when long", async () => {
    render(<EnterPage />);
    await screen.findByRole("button", { name: "Jordan" });

    expect(eventButton()).toHaveClass("min-w-0", "flex-1", "text-[15px]", "font-semibold", "whitespace-nowrap");
    expect(eventButton().querySelectorAll("svg")).toHaveLength(2);
    expect(within(eventButton()).getByText(autoEvent())).toHaveClass("truncate");
  });

  it("counts Today's Matches on the button's corner, in a green pill", async () => {
    yourMatches[autoEvent()] = 2;
    render(<EnterPage />);

    const button = await screen.findByRole("button", { name: "2 Matches today. See them" });
    const count = within(button).getByText("2");
    expect(count).toHaveClass("absolute", "h-5", "min-w-5", "rounded-full", "bg-emerald-500", "text-[13px]", "font-extrabold");
  });

  it("asks for the Event in the top line, and counts again when the Event changes", async () => {
    todays["Sat Social"] = [row("m1", "Sam & Jordan beat Riley & Casey 11–7", new Date().toISOString())];
    render(<EnterPage />);
    await screen.findByRole("button", { name: "Jordan" });
    expect(todayButton()).toHaveAccessibleName("Today's Matches");

    await openEvents();
    await tap(/^Sat Social/);
    expect(await screen.findByRole("button", { name: "1 Match today. See them" })).toBeInTheDocument();
    expect((global.fetch as jest.Mock).mock.calls.map(([url]) => url)).toContain("/api/matches/today?event=Sat%20Social");
  });

  it("counts one more as soon as a Match is saved", async () => {
    render(<EnterPage />);
    await recordMatch();
    todays[autoEvent()] = [row("m1", "Sam & Jordan beat Riley & Casey 11–7", new Date().toISOString())];
    await tap("Save Match");

    // On the entry screen, with the Saved note (#150).
    expect(await screen.findByRole("button", { name: "1 Match today. See them" })).toBeInTheDocument();
  });

  it("opens the Today sheet: a row for each, newest first, each opening its Match's page", async () => {
    todays[autoEvent()] = [
      row("m3", "Sam & Jordan beat Riley & Casey 11–7", new Date(Date.now() - 20_000).toISOString()),
      row("m2", "Sam & Avery lost to Quinn & Drew 9–11", "2026-12-18T15:42:00.000Z"),
      row("m1", "Sam & Jordan beat Morgan & Taylor 11–4", "2026-12-18T15:15:00.000Z"),
    ];
    render(<EnterPage />);
    await tap("3 Matches today. See them");

    const rows = within(todaySheet()).getAllByRole("link");
    expect(rows.map((r) => [r.textContent, r.getAttribute("href")])).toEqual([
      ["Sam & Jordan beat Riley & Casey 11–7Just now", "/match/m3"],
      ["Sam & Avery lost to Quinn & Drew 9–1110:42 AM", "/match/m2"],
      ["Sam & Jordan beat Morgan & Taylor 11–410:15 AM", "/match/m1"],
    ]);
    expect(within(todaySheet()).getByText(`${autoEvent()} · 3 today. Open one to see it, Edit it or Dispute it.`)).toHaveClass("text-[15px]");
  });

  it("draws each row at least 60px tall, with 14px corners and the edge, the result in 17px bold, when in 14px, and a chevron", async () => {
    todays[autoEvent()] = [
      row("m2", "Sam & Avery lost to Quinn & Drew 9–11", "2026-12-18T15:50:00.000Z"),
      row("m1", "Sam & Jordan beat Riley & Casey 11–7", "2026-12-18T15:42:00.000Z"),
    ];
    render(<EnterPage />);
    await tap("2 Matches today. See them");

    const link = within(todaySheet()).getAllByRole("link")[1]!; // the newest ends in Undo (#149)
    expect(link).toHaveClass("min-h-[60px]", "rounded-[14px]", "border-2", "border-(--em-edge)");
    expect(within(link).getByText("Sam & Jordan beat Riley & Casey 11–7")).toHaveClass("text-[17px]", "font-bold");
    expect(within(link).getByText("10:42 AM")).toHaveClass("text-[14px]");
    expect(link.querySelector("svg")).toBeInTheDocument();
  });

  it("says there are none yet today, and closes", async () => {
    render(<EnterPage />);
    await screen.findByRole("button", { name: "Jordan" });
    fireEvent.click(todayButton());

    expect(within(todaySheet()).getByText("No Matches yet today.")).toBeInTheDocument();
    expect(within(todaySheet()).queryByRole("link")).not.toBeInTheDocument();
    fireEvent.click(within(todaySheet()).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog", { name: "Today" })).not.toBeInTheDocument();
  });

  it("doesn't say there are none while they're still loading", async () => {
    let answer!: () => void;
    const inner = global.fetch;
    global.fetch = jest.fn((url: string, init?: RequestInit) =>
      url.startsWith("/api/matches/today")
        ? new Promise<Response>((resolve) => (answer = () => resolve(reply(200, { matches: [] }))))
        : inner(url, init),
    ) as jest.Mock;
    render(<EnterPage />);
    await screen.findByRole("button", { name: "Jordan" });
    fireEvent.click(todayButton());

    expect(within(todaySheet()).queryByText("No Matches yet today.")).not.toBeInTheDocument();
    answer();
    expect(await within(todaySheet()).findByText("No Matches yet today.")).toBeInTheDocument();
  });

  it("opens Type a round from its button", async () => {
    render(<EnterPage />);
    await tap("Type a round");
    expect(await screen.findByRole("textbox")).toBeInTheDocument();
  });

  it("shows Recording for as the segmented control, in Enter Match's colours", async () => {
    recentReply.canRecordForOthers = true;
    render(<EnterPage />);

    const group = await screen.findByRole("group", { name: "Recording for" });
    expect(group).toHaveClass("border-2", "border-(--em-edge)", "rounded-[13px]");
    expect(within(group).getByRole("button", { name: "Me" })).toHaveClass("bg-(--em-chosen)");
    expect(within(group).getByRole("button", { name: "Others" })).toHaveClass("text-(--em-sub)");
    expect(screen.getByText("Recording for", { selector: "span" })).toHaveClass("text-[15px]", "font-semibold");
  });
});

describe("light and dark", () => {
  it("is dark by default, flipped by the sun/moon button, and kept on the device", async () => {
    const { unmount } = render(<EnterPage />);
    await screen.findByRole("button", { name: "Switch to light" });
    expect(screenRoot()).toHaveAttribute("data-scheme", "dark");

    await tap("Switch to light");
    expect(screenRoot()).toHaveAttribute("data-scheme", "light");
    expect(screen.getByRole("button", { name: "Switch to dark" })).toBeInTheDocument();

    unmount();
    render(<EnterPage />);
    await screen.findByRole("button", { name: "Switch to dark" });
    expect(screenRoot()).toHaveAttribute("data-scheme", "light");
  });
});

describe("Steps and Tray", () => {
  const card = () => screen.getByTestId("tray-card");
  const trayTeam = (n: 1 | 2) => screen.getByTestId(`tray-team-${n}`);

  it("starts in Steps, and the layout picked is kept on the device", async () => {
    const { unmount } = render(<EnterPage />);
    await pickLayout("Tray");
    expect(card()).toBeInTheDocument();
    expect(screen.queryByTestId("match-summary")).not.toBeInTheDocument();

    unmount();
    render(<EnterPage />);
    expect(await screen.findByRole("button", { name: "Layout: Tray. Pick a layout" })).toBeInTheDocument();
    expect(card()).toBeInTheDocument();
  });

  it("fills names in order in Tray, highlighting the next empty slot", async () => {
    render(<EnterPage />);
    await pickLayout("Tray");
    expect(trayTeam(1)).toHaveTextContent("Sam (you)Partner");
    expect(trayTeam(2)).toHaveTextContent("OpponentOpponent");
    expect(question()).toBe("Partner");

    await tap("Jordan");
    expect(trayTeam(1)).toHaveTextContent("Sam (you)Jordan");
    expect(question()).toBe("Opponent");
    await tap("Riley");
    await tap("Casey");
    expect(trayTeam(2)).toHaveTextContent("RileyCasey");

    await tap("Clear Jordan");
    expect(question()).toBe("Partner");
    await tap("Morgan");
    expect(trayTeam(1)).toHaveTextContent("Sam (you)Morgan");
  });

  it("labels the slots Player and Opponent with Others", async () => {
    recentReply.canRecordForOthers = true;
    render(<EnterPage />);
    await pickLayout("Tray");
    await tap("Others");
    expect(trayTeam(1)).toHaveTextContent("PlayerPlayer");
    expect(question()).toBe("Player");
  });

  it("moves the score pad to the other Team by itself, or to the score box tapped", async () => {
    render(<EnterPage />);
    await pickLayout("Tray");
    for (const name of ["Jordan", "Riley", "Casey"]) await tap(name);
    await tap("Past 11, or another score");
    expect(question()).toBe("Score for Sam & Jordan");

    await tap("Score for Riley & Casey");
    expect(question()).toBe("Score for Riley & Casey");
    await tapScore("7");
    expect(question()).toBe("Score for Sam & Jordan");
    await tapScore("11");

    expect(screen.getByTestId("team-1")).toHaveAttribute("data-result", "won");
    expect(screen.getByTestId("team-2")).toHaveAttribute("data-result", "lost");
  });

  it("clears a score when its box is tapped and asks for it again", async () => {
    render(<EnterPage />);
    await pickLayout("Tray");
    for (const name of ["Jordan", "Riley", "Casey"]) await tap(name);
    await tap("Past 11, or another score");
    await tapScore("11");
    expect(question()).toBe("Score for Riley & Casey");

    await tap("Change the score of Sam & Jordan");
    expect(question()).toBe("Score for Sam & Jordan");
    await tapScore("9");
    await tapScore("11");
    expect(screen.getByTestId("team-2")).toHaveAttribute("data-result", "won");
  });

  it("keeps every filled name and score when switching mid-Match, both ways", async () => {
    render(<EnterPage />);
    await tap("Jordan");
    await tap("Riley");

    await pickLayout("Tray");
    expect(trayTeam(1)).toHaveTextContent("Sam (you)Jordan");
    expect(trayTeam(2)).toHaveTextContent("RileyOpponent");
    await tap("Casey");
    await tap("Past 11, or another score");
    await tapScore("11");

    await pickLayout("Steps");
    expect(summary()).toBe("Sam&JordanvsRiley&Casey");
    expect(question()).toBe("What did Riley & Casey score?");
    expect(screen.getByText(/Sam & Jordan scored 11/)).toBeInTheDocument();

    await tapScore("7");
    await tap("Save Match");
    await screen.findByTestId("saved-note");
    expect(sentBatches()[0].matches[0]).toMatchObject({
      team1: [{ me: true }, { playerId: "id-Jordan" }],
      team2: [{ playerId: "id-Riley" }, { playerId: "id-Casey" }],
      score: { team1: 11, team2: 7 },
    });
  });

  it("keeps the layout for Other Players", async () => {
    render(<EnterPage />);
    await pickLayout("Tray");
    await recordMatch();
    await tap("Save Match");
    await tap("Other Players");
    expect(card()).toBeInTheDocument();
    expect(trayTeam(1)).toHaveTextContent("Sam (you)Partner");
  });
});

describe("Undo, in the Today sheet (#149)", () => {
  const todaySheet = () => screen.queryByRole("dialog", { name: "Today" });
  const row = (id: string, result: string, recordedAt: string) => ({ id, result, recordedAt });
  const ROWS = [
    row("m3", "Sam & Jordan beat Riley & Casey 11–7", new Date(Date.now() - 20_000).toISOString()),
    row("m2", "Sam & Avery lost to Quinn & Drew 9–11", "2026-12-18T15:42:00.000Z"),
  ];
  const who = (playerId: string, name: string, you = false) => ({ playerId, name, you });
  /** m3 as it was saved: Sam & Jordan beat Riley & Casey 11–7. */
  const M3 = {
    id: "m3",
    team1: [who("p-sam", "Sam", true), who("id-Jordan", "Jordan")],
    team2: [who("id-Riley", "Riley"), who("id-Casey", "Casey")],
    score: { team1: 11, team2: 7 },
  };
  const undoCalls = () =>
    jest.mocked(global.fetch).mock.calls.filter(([url]) => url === "/api/matches/undo").map(([, init]) => JSON.parse(init!.body as string));

  beforeEach(() => {
    todays[autoEvent()] = [...ROWS];
  });

  it("ends only the newest row in Undo, 16px bold emerald, in place of its chevron", async () => {
    render(<EnterPage />);
    await tap("2 Matches today. See them");

    const undo = within(todaySheet()!).getAllByRole("button", { name: /^Undo/ });
    expect(undo).toHaveLength(1);
    expect(undo[0]).toHaveAccessibleName("Undo Sam & Jordan beat Riley & Casey 11–7");
    expect(undo[0]).toHaveTextContent(/^Undo$/);
    expect(undo[0]).toHaveClass("text-[16px]", "font-bold", "text-(--em-act-text)");
    const [newest, older] = within(todaySheet()!).getAllByRole("link");
    expect(newest).toHaveAttribute("href", "/match/m3");
    expect(newest!.querySelector("svg")).toBeNull();
    expect(older!.querySelector("svg")).toBeInTheDocument();
  });

  it("makes the Match Void, takes it off the sheet and the count, closes the sheet, and puts it back on the screen as it was", async () => {
    undoReply = () => reply(200, { matches: [M3] });
    render(<EnterPage />);
    await tap("Morgan"); // half filled in: replaced
    await tap("2 Matches today. See them");
    await tap("Undo Sam & Jordan beat Riley & Casey 11–7");

    expect(undoCalls()).toEqual([{ matchIds: ["m3"] }]);
    await waitFor(() => expect(todaySheet()).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "1 Match today. See them" })).toBeInTheDocument();
    expect(screen.getByTestId("team-1")).toHaveAttribute("data-result", "won");
    expect(screen.getByTestId("team-1")).toHaveTextContent(/Sam.*Jordan/);
    expect(screen.getByTestId("team-2")).toHaveTextContent(/Riley.*Casey/);

    await tap("1 Match today. See them");
    expect(within(todaySheet()!).getAllByRole("link").map((l) => l.getAttribute("href"))).toEqual(["/match/m2"]);
    fireEvent.click(within(todaySheet()!).getByRole("button", { name: "Close" }));

    await tap("Save Match");
    await screen.findByTestId("saved-note");
    expect(sentBatches()[0].matches[0]).toMatchObject({
      team1: [{ me: true }, { playerId: "id-Jordan" }],
      team2: [{ playerId: "id-Riley" }, { playerId: "id-Casey" }],
      score: { team1: 11, team2: 7 },
    });
  });

  it("clears a message from an earlier try when the Match comes back", async () => {
    undoReply = () => reply(200, { matches: [M3] });
    matchesReply = () => reply(500, { error: "server_error" });
    render(<EnterPage />);
    await recordMatch();
    await tap("Save Match");
    expect(await screen.findByRole("alert")).toBeInTheDocument();

    await tap("2 Matches today. See them");
    await tap("Undo Sam & Jordan beat Riley & Casey 11–7");
    await waitFor(() => expect(todaySheet()).not.toBeInTheDocument());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("says it once when the server fails", async () => {
    undoReply = () => reply(500, { error: "undo_failed" });
    render(<EnterPage />);
    await tap("2 Matches today. See them");
    await tap("Undo Sam & Jordan beat Riley & Casey 11–7");
    expect(await within(todaySheet()!).findByRole("alert")).toHaveTextContent(/^This Match couldn't be undone\. It's still saved\.$/);
  });

  it("puts a Match recorded for Others back with Recording for set to Others", async () => {
    recentReply.canRecordForOthers = true;
    undoReply = () =>
      reply(200, {
        matches: [{ ...M3, team1: [who("id-Avery", "Avery"), who("id-Quinn", "Quinn")], team2: [who("id-Drew", "Drew"), who("id-Taylor", "Taylor")] }],
      });
    render(<EnterPage />);
    await tap("2 Matches today. See them");
    await tap("Undo Sam & Jordan beat Riley & Casey 11–7");

    await waitFor(() => expect(todaySheet()).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Others" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("team-1")).toHaveTextContent(/Avery.*Quinn/);
    expect(screen.getByTestId("team-2")).toHaveTextContent(/Drew.*Taylor/);
  });

  it("says so in the sheet when it fails, and the Match stays saved", async () => {
    undoReply = () => reply(403, { error: "too_late", message: "A Match can be undone until midnight on the day it was recorded." });
    render(<EnterPage />);
    await tap("Morgan");
    await tap("2 Matches today. See them");
    await tap("Undo Sam & Jordan beat Riley & Casey 11–7");

    expect(await within(todaySheet()!).findByRole("alert")).toHaveTextContent(
      "This Match couldn't be undone. It's still saved. A Match can be undone until midnight on the day it was recorded.",
    );
    expect(within(todaySheet()!).getAllByRole("link")).toHaveLength(2);
    fireEvent.click(within(todaySheet()!).getByRole("button", { name: "Close" }));
    expect(screen.getByRole("button", { name: "2 Matches today. See them" })).toBeInTheDocument();
    expect(summary()).toBe("Sam&Morganvs?&?");
  });
});

describe("After a save, on the entry screen (#150)", () => {
  const note = () => screen.queryByTestId("saved-note");
  const picks = () =>
    screen.getAllByRole("button", { name: /^(Same four|Swap partners): / }).map((b) => [b.querySelector(".text-label")!.textContent, b.textContent]);
  const M1 = (more: object = {}) => ({
    id: "m1",
    team1: [{ playerId: "p-sam", name: "Sam", you: true }, { playerId: "id-Jordan", name: "Jordan", you: false }],
    team2: [{ playerId: "id-Riley", name: "Riley", you: false }, { playerId: "id-Casey", name: "Casey", you: false }],
    score: { team1: 11, team2: 7 },
    ...more,
  });

  async function save(score1 = "11", score2 = "7") {
    await recordMatch(score1, score2);
    await tap("Save Match");
    await screen.findByTestId("saved-note");
  }

  it("stays on the screen: the Saved note from your side, Next Match? and Other Players, with no Saved screen", async () => {
    render(<EnterPage />);
    await save();

    expect(screen.queryByRole("heading", { name: "Saved" })).not.toBeInTheDocument();
    expect(note()).toHaveTextContent(/^Saved · beat Riley & Casey 11–7Undo$/);
    expect(note()).toHaveClass("border-2", "border-(--em-act)", "rounded-2xl");
    expect(within(note()!).getByRole("button", { name: "Undo beat Riley & Casey 11–7" })).toHaveClass("text-[16px]", "font-bold");
    expect(screen.getByRole("heading", { level: 2, name: "Next Match?" })).toHaveClass("text-[21px]", "font-extrabold");
    expect(picks()).toEqual([
      ["Same four", "Same fourSam & Jordan vs Riley & Casey"],
      ["Swap partners", "Swap partnersSam & Riley vs Jordan & Casey"],
      ["Swap partners", "Swap partnersSam & Casey vs Jordan & Riley"],
    ]);
    expect(screen.getByRole("button", { name: /^Same four: / })).toHaveClass("min-h-[58px]", "rounded-[14px]", "border-(--em-edge)", "bg-(--em-fill)");
    expect(screen.getByRole("button", { name: "Other Players" })).toHaveClass("bg-(--em-act)");
    expect(screen.queryByRole("button", { name: "Save Match" })).not.toBeInTheDocument();
  });

  it("tells screen readers it's saved, through a status line that's there before the save", async () => {
    render(<EnterPage />);
    await recordMatch();
    const line = screen.getByRole("status");
    expect(line).toHaveTextContent(/^$/);
    await tap("Save Match");
    await screen.findByTestId("saved-note");
    expect(line).toBeInTheDocument();
    expect(line).toHaveTextContent(/^Saved · beat Riley & Casey 11–7$/);
  });

  it("says 'lost to' when you lost, your score first", async () => {
    render(<EnterPage />);
    await save("7", "11");
    expect(note()).toHaveTextContent(/^Saved · lost to Riley & Casey 7–11Undo$/);
  });

  it("fills in the four in one tap and goes on to the score, and the note goes", async () => {
    render(<EnterPage />);
    await save();
    await tap(/^Swap partners: Sam and Riley vs/);

    expect(note()).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Next Match?" })).not.toBeInTheDocument();
    expect(summary()).toBe("Sam&RileyvsJordan&Casey");
    expect(question()).toBe("Who won? Tap the score");

    await tap("Sam and Riley won 11 to 4");
    await tap("Save Match");
    await screen.findByTestId("saved-note");
    expect(sentBatches()[1].matches[0]).toMatchObject({
      team1: [{ me: true }, { playerId: "id-Riley" }],
      team2: [{ playerId: "id-Jordan" }, { playerId: "id-Casey" }],
      score: { team1: 11, team2: 4 },
    });
  });

  it("starts a new Match with you in it from Other Players", async () => {
    render(<EnterPage />);
    await save();
    await tap("Other Players");

    expect(note()).not.toBeInTheDocument();
    expect(question()).toBe("Who's your partner?");
    expect(summary()).toBe("Sam&?vs?&?");
    expect(screen.queryByRole("button", { name: "Other Players" })).not.toBeInTheDocument();
  });

  it("names both Teams when Recording for Others, and Other Players starts with all four spots empty", async () => {
    recentReply.canRecordForOthers = true;
    render(<EnterPage />);
    await tap("Others");
    for (const name of ["Avery", "Quinn", "Drew", "Taylor"]) await tap(name);
    await tap("Avery and Quinn won 11 to 7");
    await tap("Save Match");

    expect(await screen.findByTestId("saved-note")).toHaveTextContent(/^Saved · Avery & Quinn beat Drew & Taylor 11–7Undo$/);
    expect(picks()[1]).toEqual(["Swap partners", "Swap partnersAvery & Drew vs Quinn & Taylor"]);
    await tap("Other Players");
    expect(question()).toBe("Who played?");
    expect(summary()).toBe("?&?vs?&?");
  });

  it("lets the note and picks go when Recording for is switched", async () => {
    recentReply.canRecordForOthers = true;
    render(<EnterPage />);
    await save();
    await tap("Others");

    expect(note()).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Next Match?" })).not.toBeInTheDocument();
    expect(question()).toBe("Who played?");
  });

  it("takes the Match back with Undo in the note and puts it on the screen, filled in", async () => {
    undoReply = () => reply(200, { matches: [M1()] });
    render(<EnterPage />);
    await save();
    await tap("Undo beat Riley & Casey 11–7");

    await waitFor(() => expect(note()).not.toBeInTheDocument());
    expect(jest.mocked(global.fetch).mock.calls.filter(([url]) => url === "/api/matches/undo").map(([, init]) => JSON.parse(init!.body as string))).toEqual([
      { matchIds: ["m1"] },
    ]);
    expect(screen.queryByRole("heading", { name: "Next Match?" })).not.toBeInTheDocument();
    expect(screen.getByTestId("team-1")).toHaveTextContent(/Sam.*Jordan/);
    expect(screen.getByTestId("team-2")).toHaveTextContent(/Riley.*Casey/);
    expect(screen.getByRole("button", { name: "Save Match" })).toBeEnabled();
  });

  it("says so under the note when Undo fails, and the note stays", async () => {
    undoReply = () => reply(403, { error: "too_late", message: "A Match can be undone until midnight on the day it was recorded." });
    render(<EnterPage />);
    await save();
    await tap("Undo beat Riley & Casey 11–7");

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "This Match couldn't be undone. It's still saved. A Match can be undone until midnight on the day it was recorded.",
    );
    expect(note()!.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(note()).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Other Players" })).toBeInTheDocument();
  });

  describe("the Invite line", () => {
    const savedWith = (newPlayers: { id: string; displayName: string }[]) => {
      matchesReply = () => reply(201, { ok: true, eventMatchesToday: 4, matches: [{ id: "m1" }], newPlayers });
    };

    it("offers each new Player their Invite in the note, under a line", async () => {
      savedWith([
        { id: "new-1", displayName: "Harper Lane" },
        { id: "new-2", displayName: "Indigo" },
      ]);
      render(<EnterPage />);
      await save();

      expect(within(note()!).getByText("Harper Lane is new to Vector")).toBeInTheDocument();
      expect(within(note()!).getAllByRole("button", { name: /their Invite$/ }).map((b) => b.textContent)).toEqual([
        "Give Harper Lane their Invite",
        "Give Indigo their Invite",
      ]);
      await tap("Give Harper Lane their Invite");
      const qr = await screen.findByRole("img", { name: "QR code for Harper Lane's Invite" });
      expect(qr.getAttribute("src")).toContain(encodeURIComponent(`${window.location.origin}/invite/tok-new-1`));
    });

    it("isn't offered to a Guest", async () => {
      mockGuest = true;
      window.localStorage.setItem("vector.enter.addEmailOffered", "1"); // offered before: no Saved screen
      savedWith([{ id: "new-1", displayName: "Harper" }]);
      render(<EnterPage />);
      await save();

      expect(screen.queryByText(/is new to Vector/)).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /their Invite$/ })).not.toBeInTheDocument();
    });

    it("brings a new Player back by their new Player in Same four", async () => {
      savedWith([{ id: "new-1", displayName: "Harper" }]);
      render(<EnterPage />);
      for (const name of ["Jordan", "Riley"]) await tap(name);
      await tap("Search or add");
      fireEvent.change(await screen.findByRole("searchbox"), { target: { value: "Harper" } });
      await tap("Add “Harper” as a new Player");
      await tap("Sam and Jordan won 11 to 7");
      await tap("Save Match");
      await screen.findByTestId("saved-note");

      await tap(/^Same four: /);
      await tap("Sam and Jordan won 11 to 3");
      await tap("Save Match");
      await waitFor(() => expect(sentBatches()).toHaveLength(2));
      expect(sentBatches()[1].matches[0].team2).toEqual([{ playerId: "id-Riley" }, { playerId: "new-1" }]);
    });
  });

  it("in Tray, shows Next Match? in the panel, with the empty Match card waiting for the next Match", async () => {
    render(<EnterPage />);
    await pickLayout("Tray");
    for (const name of ["Jordan", "Riley", "Casey"]) await tap(name);
    await tap("Sam and Jordan won 11 to 7");
    await tap("Save Match");
    await screen.findByTestId("saved-note");

    // Hidden so the note, the picks and the button fit the phone (owner, #150).
    expect(screen.queryByTestId("tray-card")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Next Match?" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Partner" })).not.toBeInTheDocument();

    await tap(/^Same four: /);
    expect(screen.getByTestId("tray-team-1")).toHaveTextContent("Jordan");
    expect(screen.getByRole("heading", { name: "Who won? Tap the score" })).toBeInTheDocument();
  });

  it("in Tray, brings the empty Match card back with Other Players", async () => {
    render(<EnterPage />);
    await pickLayout("Tray");
    for (const name of ["Jordan", "Riley", "Casey"]) await tap(name);
    await tap("Sam and Jordan won 11 to 7");
    await tap("Save Match");
    await screen.findByTestId("saved-note");
    await tap("Other Players");

    expect(screen.getByTestId("tray-card")).toHaveTextContent(/^Sam \(you\)Partner–OpponentOpponent–$/);
    expect(screen.getByRole("heading", { name: "Partner" })).toBeInTheDocument();
  });
});

describe("Pick a layout (#147)", () => {
  const card = (name: string) => within(layoutSheet()!).getByRole("button", { name });

  it("opens from the Layout button: a card for Steps and Tray, each with its drawing and line, the chosen one marked", async () => {
    render(<EnterPage />);
    await tap("Layout: Steps. Pick a layout");

    const sheet = layoutSheet()!;
    expect(within(sheet).getAllByRole("button", { name: /^(Steps|Tray|Court|Baseline|Courts)$/ }).map((b) => b.getAttribute("aria-pressed"))).toEqual([
      "true",
      "false",
      "false",
      "false",
      "false",
    ]);
    expect(card("Steps")).toHaveAccessibleDescription("One question at a time");
    expect(card("Tray")).toHaveAccessibleDescription("The Match on top, names below");
    expect(card("Court")).toHaveAccessibleDescription("The Match on a court, from above");
    expect(card("Baseline")).toHaveAccessibleDescription("The court as you see it from your baseline");
    expect(card("Courts")).toHaveAccessibleDescription("All your Event's courts at once");
    for (const name of ["Steps", "Tray", "Court", "Baseline", "Courts"]) expect(card(name).querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(within(sheet).getByText("Vector keeps your pick on this phone.")).toBeInTheDocument();
  });

  it("switches to the card picked, keeps what's filled in, and closes the sheet", async () => {
    render(<EnterPage />);
    await tap("Jordan");
    await tap("Riley");

    await pickLayout("Tray");
    expect(layoutSheet()).not.toBeInTheDocument();
    expect(screen.getByTestId("tray-team-1")).toHaveTextContent("Sam (you)Jordan");
    expect(screen.getByTestId("tray-team-2")).toHaveTextContent("RileyOpponent");

    await tap("Layout: Tray. Pick a layout");
    expect(card("Tray")).toHaveAttribute("aria-pressed", "true");
    expect(card("Steps")).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(card("Steps"));
    expect(layoutSheet()).not.toBeInTheDocument();
    expect(summary()).toBe("Sam&JordanvsRiley&?");
  });

  it("closes with the chosen card tapped, changing nothing", async () => {
    render(<EnterPage />);
    await tap("Jordan");
    await pickLayout("Steps");
    expect(layoutSheet()).not.toBeInTheDocument();
    expect(summary()).toBe("Sam&Jordanvs?&?");
  });

  it("draws the cards in the mockup's look: two a row, the edge and fill, an emerald edge and a check on the chosen one", async () => {
    render(<EnterPage />);
    await tap("Layout: Steps. Pick a layout");

    expect(card("Steps").parentElement).toHaveClass("grid", "grid-cols-2", "gap-2.5");
    expect(card("Tray")).toHaveClass("rounded-[14px]", "border-2", "border-(--em-edge)", "bg-(--em-fill)");
    expect(card("Steps")).toHaveClass("border-(--em-act)");
    expect(card("Steps").querySelector("[data-check]")).toHaveClass("h-6", "w-6", "bg-(--em-act)");
    expect(card("Tray").querySelector("[data-check]")).toBeNull();
    expect(within(card("Tray")).getByText("Tray")).toHaveClass("text-[17px]", "font-extrabold");
    expect(within(card("Tray")).getByText("The Match on top, names below")).toHaveClass("text-[13px]");
    expect(within(layoutSheet()!).getByText("Vector keeps your pick on this phone.")).toHaveClass("text-[14px]");
  });
});

/** Court's steps, the same on Baseline (#152) and on Courts' one court (#153): only the drawing differs. */
const DRAWING = { Court: "court", Baseline: "baseline", Courts: "courts" } as const;
describe.each(["Court", "Baseline", "Courts"] as const)("The steps on %s (#151, #152, #153)", (name) => {
  const spot = (slot: number) => screen.getByTestId(`court-spot-${slot}`);
  const drawing = () => screen.getByTestId(DRAWING[name]);
  const filling = () => screen.getAllByRole("button", { name: /, being filled$/ });

  it("is in the picker, and switching to it keeps what's filled in, the next empty spot glowing", async () => {
    render(<EnterPage />);
    await tap("Jordan");
    await pickLayout(name);

    expect(screen.getByRole("button", { name: `Layout: ${name}. Pick a layout` })).toBeInTheDocument();
    expect(screen.queryByTestId("match-summary")).not.toBeInTheDocument();
    expect(spot(0)).toHaveTextContent(/^Samyou$/);
    expect(within(spot(1)).getByRole("button", { name: "Clear Jordan" })).toBeInTheDocument();
    expect(filling().map((b) => b.getAttribute("aria-label"))).toEqual(["Opponent, being filled"]);
    expect(within(spot(2)).getByRole("button", { name: "Opponent, being filled" })).toBeInTheDocument();
    expect(within(spot(3)).getByRole("button", { name: "Opponent, empty" })).toBeInTheDocument();
    expect(question()).toBe("Who did you play?");
    expect(screen.getByRole("heading", { level: 2, name: "Who did you play?" })).toHaveClass("text-[21px]", "font-extrabold");
  });

  it("fills the glowing spot, and a tapped empty spot is the one filled next", async () => {
    render(<EnterPage />);
    await pickLayout(name);
    expect(question()).toBe("Who's your partner?");
    expect(screen.getByRole("button", { name: "Roster" })).toBeInTheDocument();

    fireEvent.click(within(spot(2)).getByRole("button", { name: "Opponent, empty" }));
    expect(filling().map((b) => b.closest("[data-testid]")!.getAttribute("data-testid"))).toEqual(["court-spot-2"]);
    expect(question()).toBe("Who did you play?");

    await tap("Riley");
    expect(spot(2)).toHaveTextContent("Riley");
    expect(question()).toBe("Who's your partner?"); // back to the first empty spot
    fireEvent.click(within(spot(3)).getByRole("button", { name: "Opponent, empty" }));
    await tap("Casey");
    expect(spot(3)).toHaveTextContent("Casey");
    await tap("Jordan");
    expect(spot(1)).toHaveTextContent("Jordan");
    expect(question()).toBe("Who won? Tap the score");
  });

  it("clears a name when it's tapped, and its spot glows", async () => {
    render(<EnterPage />);
    await pickLayout(name);
    for (const n of ["Jordan", "Riley", "Casey"]) await tap(n);

    await tap("Clear Jordan");
    await tap("Clear Casey");
    expect(within(spot(3)).getByRole("button", { name: "Opponent, being filled" })).toBeInTheDocument();
    expect(within(spot(1)).getByRole("button", { name: "Partner, empty" })).toBeInTheDocument();
    await tap("Morgan");
    expect(spot(3)).toHaveTextContent("Morgan");
    expect(within(spot(1)).getByRole("button", { name: "Partner, being filled" })).toBeInTheDocument();
  });

  it("asks for the score in one tap under the court, each score 42px tall", async () => {
    render(<EnterPage />);
    await pickLayout(name);
    for (const n of ["Jordan", "Riley", "Casey"]) await tap(n);

    expect(question()).toBe("Who won? Tap the score");
    expect(screen.getByRole("button", { name: "Sam and Jordan won 11 to 7" })).toHaveClass("h-[42px]");
    expect(screen.getByRole("button", { name: "Past 11, or another score" })).toHaveClass("h-11");
  });

  it("puts the score on the court, the losers faded and the result line below, and the score box changes it", async () => {
    render(<EnterPage />);
    await pickLayout(name);
    for (const n of ["Jordan", "Riley", "Casey"]) await tap(n);
    await tap("Sam and Jordan won 11 to 7");

    expect(within(spot(2)).getByRole("button", { name: "Clear Riley" })).toHaveClass("opacity-50");
    expect(within(spot(1)).getByRole("button", { name: "Clear Jordan" })).not.toHaveClass("opacity-50");
    const line = screen.getByText(/beat Riley & Casey/);
    expect(line).toHaveTextContent(/^Sam & Jordan beat Riley & Casey 11–7$/);
    expect(line).toHaveClass("text-center", "text-[22px]", "font-extrabold");
    expect(within(line).getByText("11–7")).toHaveClass("text-(--em-act-text)");
    expect(screen.getByText("Tap a name or the score to change it")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 2 })).not.toBeInTheDocument();
    expect(screen.queryByTestId("team-1")).not.toBeInTheDocument(); // not Steps' finished blocks

    fireEvent.click(screen.getByRole("button", { name: "Change the score: Sam and Jordan 11, Riley and Casey 7" }));
    expect(question()).toBe("Who won? Tap the score");
    expect(screen.queryByText(/beat/)).not.toBeInTheDocument();
  });

  it("takes the score off the court while a name is cleared, and puts it back with the fourth name", async () => {
    render(<EnterPage />);
    await pickLayout(name);
    for (const n of ["Jordan", "Riley", "Casey"]) await tap(n);
    await tap("Sam and Jordan won 11 to 7");

    await tap("Clear Riley");
    expect(screen.queryByRole("button", { name: /^Change the score: / })).not.toBeInTheDocument();
    expect(screen.queryByText(/beat/)).not.toBeInTheDocument();
    expect(within(spot(2)).getByRole("button", { name: "Opponent, being filled" })).toBeInTheDocument();
    expect(question()).toBe("Who did you play?");

    await tap("Morgan");
    expect(screen.getByText(/beat/)).toHaveTextContent("Sam & Jordan beat Morgan & Casey 11–7");
  });

  it("gives each name and each empty spot a 44px tap target", async () => {
    render(<EnterPage />);
    await pickLayout(name);
    await tap("Jordan");
    expect(screen.getByRole("button", { name: "Clear Jordan" })).toHaveClass("min-h-11", "min-w-11");
    for (const s of [2, 3]) expect(within(spot(s)).getByRole("button")).toHaveClass("min-h-11", "min-w-11");
  });

  // On Courts, Recording for is a Scorekeeper's or Admin's, who gets every court of a Round (#154).
  const withRecordingFor = name !== "Courts";

  if (withRecordingFor) {
    it("lets go of a tapped spot when Recording for changes", async () => {
      recentReply.canRecordForOthers = true;
      render(<EnterPage />);
      await pickLayout(name);
      fireEvent.click(within(await screen.findByTestId("court-spot-3")).getByRole("button", { name: "Opponent, empty" }));
      await tap("Others");
      expect(within(spot(0)).getByRole("button", { name: "Player, being filled" })).toBeInTheDocument();
      expect(within(spot(3)).getByRole("button", { name: "Player, empty" })).toBeInTheDocument();
    });
  }

  it("asks each Team's points on the pad after 'Past 11', then saves the Match", async () => {
    render(<EnterPage />);
    await pickLayout(name);
    await recordMatch("15", "13");

    expect(screen.getByText(/beat Riley & Casey/)).toHaveTextContent("Sam & Jordan beat Riley & Casey 15–13");
    await tap("Save Match");
    await screen.findByTestId("saved-note");
    expect(sentBatches()[0].matches[0]).toMatchObject({
      team1: [{ me: true }, { playerId: "id-Jordan" }],
      team2: [{ playerId: "id-Riley" }, { playerId: "id-Casey" }],
      score: { team1: 15, team2: 13 },
    });
  });

  if (withRecordingFor) {
    it("with Others, has four empty Player spots and none is you", async () => {
      recentReply.canRecordForOthers = true;
      render(<EnterPage />);
      await pickLayout(name);
      await tap("Others");

      expect(screen.queryByText("you")).not.toBeInTheDocument();
      expect([0, 1, 2, 3].map((s) => within(spot(s)).getByRole("button").getAttribute("aria-label"))).toEqual([
        "Player, being filled",
        "Player, empty",
        "Player, empty",
        "Player, empty",
      ]);
      expect(question()).toBe("Who played?");
    });
  }

  it("after a save, shows the note, Next Match? and Other Players, the empty court waiting for the next Match", async () => {
    render(<EnterPage />);
    await pickLayout(name);
    await recordMatch();
    await tap("Save Match");
    await screen.findByTestId("saved-note");

    // Courts' court is small enough to stay; Court and Baseline make room for the picks (#153).
    if (name === "Courts") expect(drawing()).toBeInTheDocument();
    else expect(screen.queryByTestId(DRAWING[name])).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Next Match?" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Jordan" })).not.toBeInTheDocument();

    await tap(/^Same four: /);
    expect(screen.queryByTestId("saved-note")).not.toBeInTheDocument();
    expect(drawing()).toBeInTheDocument();
    expect(spot(3)).toHaveTextContent("Casey");
    expect(question()).toBe("Who won? Tap the score");

    await tap("Riley and Casey won 11 to 9");
    await tap("Save Match");
    await screen.findByTestId("saved-note");
    await tap("Other Players");
    expect(screen.queryByTestId("saved-note")).not.toBeInTheDocument();
    expect(spot(0)).toHaveTextContent(/^Samyou$/);
    expect([1, 2, 3].map((s) => within(spot(s)).getByRole("button").getAttribute("aria-label"))).toEqual([
      "Partner, being filled",
      "Opponent, empty",
      "Opponent, empty",
    ]);
    expect(question()).toBe("Who's your partner?");
  });
});

describe("The Court layout (#151)", () => {
  const spot = (slot: number) => screen.getByTestId(`court-spot-${slot}`);
  const court = () => screen.getByTestId("court");
  /** An empty spot's pill, inside its 44px tap target. */
  const pill = (slot: number, label: string) => within(spot(slot)).getByRole("button", { name: label }).firstElementChild;

  it("draws their half beyond the net and yours nearest you, with the court's lines, kitchens and net", async () => {
    render(<EnterPage />);
    await pickLayout("Court");

    const order = within(court()).getAllByTestId(/^court-spot-/).map((s) => s.dataset.testid);
    expect(order).toEqual(["court-spot-2", "court-spot-3", "court-spot-0", "court-spot-1"]);
    expect(court()).toHaveClass("rounded-2xl", "border-2", "border-(--em-court-line)", "bg-(--em-court)");
    expect(spot(2).parentElement).toHaveClass("h-20");
    expect(screen.getAllByTestId(/^kitchen-/).map((k) => k.className)).toEqual([
      expect.stringContaining("h-[38px]"),
      expect.stringContaining("h-[38px]"),
    ]);
    expect(screen.getByTestId("kitchen-2")).toHaveClass("bg-(--em-kitchen)");
    expect(screen.getByTestId("net")).toHaveAttribute("aria-hidden", "true");
  });

  it("shows a Player by their name alone, 'you' under the Recorder's, and an empty spot as a dashed pill", async () => {
    render(<EnterPage />);
    await pickLayout("Court");
    await tap("Jordan");

    expect(within(spot(0)).getByText("Sam")).toHaveClass("truncate", "text-[19px]", "font-extrabold");
    expect(within(spot(0)).getByText("you")).toHaveClass("text-[13px]", "font-semibold");
    expect(within(spot(1)).getByText("Jordan")).toHaveClass("truncate", "text-[19px]", "font-extrabold");
    expect(within(spot(1)).queryByText("you")).not.toBeInTheDocument();
    expect(pill(3, "Opponent, empty")).toHaveClass("h-10", "border-dashed", "rounded-full");
    expect(pill(2, "Opponent, being filled")).toHaveClass("border-solid", "border-(--em-act-text)", "shadow-[0_0_0_5px_var(--em-glow)]");
  });

  it("is shorter once the four are in, so the score fits under it: 48px service boxes, the names still 19px", async () => {
    render(<EnterPage />);
    await pickLayout("Court");
    await tap("Jordan");
    await tap("Riley");
    expect(spot(2).parentElement).toHaveClass("h-20");

    await tap("Casey");
    expect(spot(2).parentElement).toHaveClass("h-12");
    expect(spot(0).parentElement).toHaveClass("h-12");
    expect(within(spot(2)).getByText("Riley")).toHaveClass("text-[19px]");
    await tap("Sam and Jordan won 11 to 7");
    expect(spot(2).parentElement).toHaveClass("h-12");
    expect(screen.getByRole("button", { name: /^Change the score: / })).toHaveClass("top-12");

    await tap("Clear Casey");
    expect(spot(2).parentElement).toHaveClass("h-20");
  });

  it("puts the score on the net once it's in: the W and L in the kitchens and the winners' half glowing", async () => {
    render(<EnterPage />);
    await pickLayout("Court");
    for (const name of ["Jordan", "Riley", "Casey"]) await tap(name);
    await tap("Sam and Jordan won 11 to 7");

    const box = screen.getByRole("button", { name: "Change the score: Sam and Jordan 11, Riley and Casey 7" });
    expect(box).toHaveTextContent(/^711$/); // theirs above the line, yours below
    expect(box).toHaveClass("h-[82px]", "w-[70px]", "rounded-[14px]", "border-2", "border-(--em-court-line)", "bg-(--em-bg)");
    expect(within(box).getByText("11")).toHaveClass("text-[30px]", "font-extrabold", "text-(--em-act-text)");
    expect(within(box).getByText("7")).not.toHaveClass("text-(--em-act-text)");
    expect(screen.getByTestId("kitchen-1")).toHaveTextContent("W");
    expect(screen.getByTestId("kitchen-2")).toHaveTextContent("L");
    expect(screen.getByTestId("half-1")).toHaveAttribute("data-won", "true");
    expect(screen.getByTestId("half-2")).toHaveAttribute("data-won", "false");

    await tap("Clear Riley");
    expect(screen.getByTestId("kitchen-1")).not.toHaveTextContent("W");
    expect(screen.getByTestId("half-1")).toHaveAttribute("data-won", "false");
  });

  describe("the layout it starts on", () => {
    it("is Court for a New Player with no pick kept, and the phone keeps it", async () => {
      recentReply.newPlayer = true;
      render(<EnterPage />);
      expect(await screen.findByTestId("court")).toBeInTheDocument();
      expect(window.localStorage.getItem("vector.enter.layout")).toBe("court");
    });

    it("is Steps for anyone else with no pick kept, kept as no pick", async () => {
      recentReply.newPlayer = false;
      render(<EnterPage />);
      expect(await screen.findByTestId("match-summary")).toBeInTheDocument();
      expect(screen.queryByTestId("court")).not.toBeInTheDocument();
      expect(window.localStorage.getItem("vector.enter.layout")).toBeNull();
    });

    it("is the pick kept on the phone, even for a New Player", async () => {
      recentReply.newPlayer = true;
      window.localStorage.setItem("vector.enter.layout", "tray");
      render(<EnterPage />);
      expect(await screen.findByTestId("tray-card")).toBeInTheDocument();
      expect(screen.queryByTestId("court")).not.toBeInTheDocument();
    });
  });
});

describe("The Baseline layout (#152)", () => {
  const spot = (slot: number) => screen.getByTestId(`court-spot-${slot}`);
  const baseline = () => screen.getByTestId("baseline");
  const pill = (slot: number, label: string) => within(spot(slot)).getByRole("button", { name: label }).firstElementChild;

  it("draws the court as you see it from your baseline: theirs beyond the net, yours nearest you", async () => {
    render(<EnterPage />);
    await pickLayout("Baseline");

    const order = within(baseline()).getAllByTestId(/^court-spot-/).map((s) => s.dataset.testid);
    expect(order).toEqual(["court-spot-2", "court-spot-3", "court-spot-0", "court-spot-1"]);
    expect(baseline()).toHaveClass("h-[290px]", "rounded-2xl", "bg-(--em-fill)");
    expect(baseline().querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(screen.queryByTestId("court")).not.toBeInTheDocument();
  });

  it("shows the names nearest you at 20px and the far ones at 16px, both cut short, and smaller pills beyond the net", async () => {
    render(<EnterPage />);
    await pickLayout("Baseline");
    for (const name of ["Jordan", "Riley"]) await tap(name);

    expect(within(spot(0)).getByText("Sam")).toHaveClass("truncate", "text-[20px]", "font-extrabold");
    expect(within(spot(0)).getByText("you")).toHaveClass("text-[13px]", "font-semibold");
    expect(within(spot(1)).getByText("Jordan")).toHaveClass("truncate", "text-[20px]", "font-extrabold");
    expect(within(spot(2)).getByText("Riley")).toHaveClass("truncate", "text-[16px]", "font-extrabold");
    expect(pill(3, "Opponent, being filled")).toHaveClass("h-9", "text-[14px]", "shadow-[0_0_0_5px_var(--em-glow)]");

    await tap("Clear Jordan");
    expect(pill(1, "Partner, being filled")).toHaveClass("h-10", "text-[15px]");
    expect(pill(3, "Opponent, empty")).toHaveClass("h-9", "border-dashed");
  });

  it("is shorter for the score in one tap, so it fits under the court, and makes room for the score box once it's in", async () => {
    render(<EnterPage />);
    await pickLayout("Baseline");
    for (const name of ["Jordan", "Riley", "Casey"]) await tap(name);
    expect(baseline()).toHaveClass("h-[182px]");
    await tap("Sam and Jordan won 11 to 7");
    expect(baseline()).toHaveClass("h-[250px]");
    await tap("Change the score: Sam and Jordan 11, Riley and Casey 7");
    expect(baseline()).toHaveClass("h-[182px]");
    await tap("Sam and Jordan won 11 to 7");
    await tap("Clear Casey");
    expect(baseline()).toHaveClass("h-[290px]");
  });

  it("hangs the score on the net: a row for each Team, theirs first, with its W or L and its points", async () => {
    render(<EnterPage />);
    await pickLayout("Baseline");
    for (const name of ["Jordan", "Riley", "Casey"]) await tap(name);
    await tap("Sam and Jordan won 11 to 7");

    const box = screen.getByRole("button", { name: "Change the score: Sam and Jordan 11, Riley and Casey 7" });
    expect(box).toHaveTextContent(/^L7W11$/);
    expect(box).toHaveClass("h-[110px]", "w-[123px]", "rounded-[14px]", "border-2", "border-(--em-court-line)", "bg-(--em-bg)");
    expect(within(box).getByText("W")).toHaveClass("h-10", "w-10", "bg-(--em-won)");
    expect(within(box).getByText("L")).toHaveClass("h-10", "w-10", "bg-(--em-lost)");
    expect(within(box).getByText("11")).toHaveClass("text-[44px]", "font-extrabold", "text-(--em-act-text)");
    expect(within(box).getByText("7")).toHaveClass("text-[44px]", "text-(--em-sub)");
  });
});

describe("The Courts layout for a Player: their one court (#153)", () => {
  const spot = (slot: number) => screen.getByTestId(`court-spot-${slot}`);
  const courts = () => screen.getByTestId("courts");
  const court = () => screen.getByTestId("courts-court");
  const pill = (slot: number, label: string) => within(spot(slot)).getByRole("button", { name: label }).firstElementChild;
  const scorePill = () => screen.queryByTestId("score-pill");

  it("lays the court across the phone under 'Court 1': your Team on the left, theirs on the right, the net down the middle", async () => {
    render(<EnterPage />);
    await pickLayout("Courts");

    expect(within(courts()).getByText("Court 1")).toHaveClass("text-label", "text-(--em-sub)");
    const order = within(court()).getAllByTestId(/^court-spot-/).map((s) => s.dataset.testid);
    expect(order).toEqual(["court-spot-0", "court-spot-1", "court-spot-2", "court-spot-3"]);
    expect(court()).toHaveClass("h-[150px]", "rounded-[14px]", "border-2", "border-(--em-court-line)", "bg-(--em-court)");
    expect(within(court()).getAllByTestId(/^kitchen-/).map((k) => k.className)).toEqual([
      expect.stringContaining("w-[22px]"),
      expect.stringContaining("w-[22px]"),
    ]);
    expect(within(court()).getByTestId("net")).toHaveAttribute("aria-hidden", "true");
    expect(screen.queryByTestId("court")).not.toBeInTheDocument();
  });

  it("shows names at 16px, cut short, 'you' under the Recorder's, and an empty spot as a 30px dashed pill", async () => {
    render(<EnterPage />);
    await pickLayout("Courts");
    await tap("Jordan");

    expect(within(spot(0)).getByText("Sam")).toHaveClass("truncate", "text-[16px]", "font-extrabold");
    expect(within(spot(0)).getByText("you")).toHaveClass("text-[13px]", "font-semibold");
    expect(within(spot(1)).getByText("Jordan")).toHaveClass("truncate", "text-[16px]", "font-extrabold");
    expect(pill(2, "Opponent, being filled")).toHaveClass("h-[30px]", "text-[13px]", "border-solid", "shadow-[0_0_0_5px_var(--em-glow)]");
    expect(pill(3, "Opponent, empty")).toHaveClass("h-[30px]", "border-dashed");
  });

  it("has no Score pill while names go in; once the four are in, the Score pill glows in the middle of the court", async () => {
    render(<EnterPage />);
    await pickLayout("Courts");
    for (const name of ["Jordan", "Riley"]) await tap(name);
    expect(scorePill()).not.toBeInTheDocument();

    await tap("Casey");
    expect(scorePill()).toHaveTextContent(/^Score$/);
    expect(scorePill()).toHaveClass("h-9", "border-(--em-act-text)", "text-(--em-act-text)", "shadow-[0_0_0_5px_var(--em-glow)]");
    expect(court()).toHaveClass("h-[150px]", "shadow-[0_0_0_4px_var(--em-glow)]");
  });

  it("puts the score in the middle once it's in, the winners' points in emerald, and a W or L at each end", async () => {
    render(<EnterPage />);
    await pickLayout("Courts");
    for (const name of ["Jordan", "Riley", "Casey"]) await tap(name);
    await tap("Sam and Jordan won 11 to 7");

    expect(scorePill()).not.toBeInTheDocument();
    const box = screen.getByRole("button", { name: "Change the score: Sam and Jordan 11, Riley and Casey 7" });
    expect(box).toHaveTextContent(/^11 – 7$/);
    expect(box).toHaveClass("min-h-11", "min-w-11"); // a 44px tap target, the pill inside it
    expect(box.firstElementChild).toHaveClass("h-9", "border-2", "border-(--em-court-line)", "bg-(--em-bg)", "text-[18px]", "font-extrabold");
    expect(within(box).getByText("11")).toHaveClass("text-(--em-act-text)");
    expect(within(box).getByText("7")).toHaveClass("text-(--em-sub)");
    expect(screen.getByTestId("courts-mark-1")).toHaveTextContent("W");
    expect(screen.getByTestId("courts-mark-1")).toHaveClass("h-[22px]", "w-[22px]", "text-[13px]", "bg-(--em-won)");
    expect(screen.getByTestId("courts-mark-2")).toHaveTextContent("L");
    expect(screen.getByTestId("courts-mark-2")).toHaveClass("bg-(--em-lost)");
    expect(court()).toHaveClass("h-[150px]");
    expect(court()).not.toHaveClass("shadow-[0_0_0_4px_var(--em-glow)]");
  });

  it("has no − or + buttons, no Rounds and no Sitting out", async () => {
    render(<EnterPage />);
    await pickLayout("Courts");

    expect(within(courts()).getAllByText(/^Court \d$/)).toHaveLength(1);
    expect(screen.queryByRole("button", { name: /court (fewer|more)/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Round/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Sitting out/)).not.toBeInTheDocument();
  });

  it("after a save, keeps the court with you on it and nothing glowing; a tapped empty spot starts the next Match there", async () => {
    render(<EnterPage />);
    await pickLayout("Courts");
    await recordMatch();
    await tap("Save Match");
    await screen.findByTestId("saved-note");

    expect(spot(0)).toHaveTextContent(/^Samyou$/);
    expect(screen.queryAllByRole("button", { name: /, being filled$/ })).toHaveLength(0);
    expect(screen.getByRole("heading", { level: 2, name: "Next Match?" })).toBeInTheDocument();

    fireEvent.click(within(spot(3)).getByRole("button", { name: "Opponent, empty" }));
    expect(screen.queryByTestId("saved-note")).not.toBeInTheDocument();
    expect(within(spot(3)).getByRole("button", { name: "Opponent, being filled" })).toBeInTheDocument();
    expect(question()).toBe("Who did you play?");
  });

  describe("after a save, makes room as Court does, the court waiting, where it wouldn't fit", () => {
    async function saveOnCourts() {
      render(<EnterPage />);
      await pickLayout("Courts");
      await recordMatch();
      await tap("Save Match");
      await screen.findByTestId("saved-note");
    }

    it("when the Saved note gives a new Player their Invite", async () => {
      matchesReply = () =>
        reply(201, { ok: true, eventMatchesToday: 4, matches: [{ id: "m1" }], newPlayers: [{ id: "new-1", displayName: "Harper" }] });
      await saveOnCourts();
      expect(screen.getByRole("button", { name: "Give Harper their Invite" })).toBeInTheDocument();
      expect(screen.queryByTestId("courts")).not.toBeInTheDocument();
    });
  });
});

describe("Courts for a Scorekeeper or Admin: every court of a Round (#154)", () => {
  /** A Roster of eight, you among them: two courts. */
  const ROSTER = ["Jordan", "Riley", "Casey", "Morgan", "Taylor", "Avery", "Quinn"];
  const court = (n: number) => screen.getByTestId(`round-court-${n}`);
  const spotOn = (n: number, slot: number) => within(court(n)).getByTestId(`court-spot-${slot}`);
  const glowing = () => screen.getAllByRole("button", { name: /, being filled$/ });
  const tiles = () => screen.getByTestId("round-tiles");
  const scoreSheet = () => screen.queryByRole("dialog", { name: /· who won\?$/ });
  const heading = () => screen.getByRole("heading", { level: 2 }).textContent;

  beforeEach(() => {
    recentReply.canRecordForOthers = true;
    rosters[autoEvent()] = [onRoster("Sam", { you: true }), ...ROSTER.map((n) => onRoster(n))];
  });

  /** Courts, then every court filled from the tiles, in order. */
  async function fillBoth() {
    render(<EnterPage />);
    await pickLayout("Courts");
    for (const name of ROSTER) fireEvent.click(await within(await screen.findByTestId("round-tiles")).findByRole("button", { name }));
  }

  /** Each court's Score pill, then a score in one tap in its sheet. */
  async function scoreCourt(n: number, winners: string, losers: number) {
    fireEvent.click(within(court(n)).getByRole("button", { name: /^Score Court \d$|^Change the score/ }));
    fireEvent.click(within(scoreSheet()!).getByRole("button", { name: `${winners} won 11 to ${losers}` }));
  }

  it("shows every court of Round 1, the Roster's Players ÷ 4, with you on Court 1", async () => {
    render(<EnterPage />);
    await pickLayout("Courts");

    expect(await screen.findByRole("heading", { level: 2, name: "Round 1" })).toHaveClass("text-[21px]", "font-extrabold");
    expect(screen.getByText("2 courts")).toBeInTheDocument();
    expect(within(court(1)).getByText("Court 1")).toHaveClass("text-label");
    expect(within(court(2)).getByText("Court 2")).toHaveClass("text-label");
    expect(within(court(1)).getByTestId("courts-court")).toHaveClass("h-20");
    expect(spotOn(1, 0)).toHaveTextContent(/^Samyou$/);
    expect(glowing().map((b) => b.getAttribute("aria-label"))).toEqual(["Player, being filled"]);
    expect(within(spotOn(1, 1)).getByRole("button", { name: "Player, being filled" })).toBeInTheDocument();
    expect(within(spotOn(2, 0)).getByRole("button", { name: "Player, empty" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Score/ })).not.toBeInTheDocument();
  });

  it("gives anyone who can't record for others their one court", async () => {
    recentReply.canRecordForOthers = false;
    render(<EnterPage />);
    await pickLayout("Courts");
    expect(await screen.findByTestId("courts-court")).toHaveClass("h-[150px]");
    expect(screen.queryByText(/^Round \d/)).not.toBeInTheDocument();
  });

  it("starts at one court with an empty Roster, and − and + change the count, − stopping at one", async () => {
    rosters[autoEvent()] = [];
    render(<EnterPage />);
    await pickLayout("Courts");

    expect(await screen.findByText("1 court")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "One court fewer" })).toBeDisabled();
    await tap("One court more");
    await tap("One court more");
    expect(screen.getByText("3 courts")).toBeInTheDocument();
    expect(screen.getAllByTestId(/^round-court-/)).toHaveLength(3);
    for (const name of ["One court fewer", "One court more"]) expect(screen.getByRole("button", { name })).toHaveClass("h-[34px]", "w-[34px]", "rounded-full");
    await tap("One court fewer");
    expect(screen.getByText("2 courts")).toBeInTheDocument();
  });

  it("keeps the count on the phone for the Event", async () => {
    const { unmount } = render(<EnterPage />);
    await pickLayout("Courts");
    await tap("One court more");
    expect(screen.getByText("3 courts")).toBeInTheDocument();
    unmount();

    render(<EnterPage />);
    expect(await screen.findByText("3 courts")).toBeInTheDocument();
  });

  it("puts each tapped Player in the glowing spot, the next spot glowing, and a tapped name clears its spot", async () => {
    render(<EnterPage />);
    await pickLayout("Courts");

    expect(within(tiles()).getByText("Tap a Player into the glowing spot")).toHaveClass("text-[14px]", "font-bold");
    expect(within(tiles()).getByRole("button", { name: "Jordan" })).toHaveClass("h-11", "rounded-xl", "text-[15px]", "font-semibold");
    expect(within(tiles()).getByTestId("round-tile-grid")).toHaveClass("grid-cols-3", "gap-2");
    fireEvent.click(within(tiles()).getByRole("button", { name: "Jordan" }));
    fireEvent.click(within(tiles()).getByRole("button", { name: "Riley" }));
    expect(spotOn(1, 1)).toHaveTextContent("Jordan");
    expect(spotOn(1, 2)).toHaveTextContent("Riley");
    expect(within(tiles()).queryByRole("button", { name: "Jordan" })).not.toBeInTheDocument();
    expect(within(spotOn(1, 3)).getByRole("button", { name: "Player, being filled" })).toBeInTheDocument();

    await tap("Clear Jordan");
    expect(within(spotOn(1, 1)).getByRole("button", { name: "Player, being filled" })).toBeInTheDocument();
    fireEvent.click(within(tiles()).getByRole("button", { name: "Casey" }));
    expect(spotOn(1, 1)).toHaveTextContent("Casey");
  });

  it("fills the glowing spot from Find or add", async () => {
    render(<EnterPage />);
    await pickLayout("Courts");
    fireEvent.click(within(tiles()).getByRole("button", { name: "Find or add" }));
    fireEvent.change(await screen.findByRole("searchbox"), { target: { value: "Dre" } });
    fireEvent.click(await within(screen.getByRole("dialog")).findByRole("button", { name: /^Drew/ }));
    expect(spotOn(1, 1)).toHaveTextContent("Drew");
  });

  it("warns about a look-alike name before adding it as a new Player", async () => {
    render(<EnterPage />);
    await pickLayout("Courts");
    fireEvent.click(within(await screen.findByTestId("round-tiles")).getByRole("button", { name: "Find or add" }));
    fireEvent.change(await screen.findByRole("searchbox"), { target: { value: "Dre" } });
    await tap("Add “Dre” as a new Player");

    const sheet = screen.getByRole("dialog", { name: "Find a Player" });
    expect(within(sheet).getByText(/Players with this name already exist/)).toHaveClass("bg-(--em-warn)");
    fireEvent.click(within(sheet).getByRole("button", { name: "No, add “Dre” as a new Player" }));
    expect(spotOn(1, 1)).toHaveTextContent("Dre");
  });

  it("scores each court in its own sheet, in one tap, and counts the courts scored", async () => {
    await fillBoth();
    expect(heading()).toBe("Round 1 · tap each score");
    expect(screen.queryByTestId("round-tiles")).not.toBeInTheDocument();
    // − and + are there while names go in, so the heading fits on one line once every court is full.
    expect(screen.queryByRole("button", { name: "One court more" })).not.toBeInTheDocument();
    expect(screen.queryByText("2 courts")).not.toBeInTheDocument();
    expect(screen.getByText("0 of 2 courts scored")).toBeInTheDocument();
    const pill = within(court(2)).getByRole("button", { name: "Score Court 2" });
    expect(pill.firstElementChild).toHaveClass("border-dashed");

    fireEvent.click(pill);
    expect(scoreSheet()).toHaveAccessibleName("Court 2 · who won?");
    expect(within(court(2)).getByTestId("courts-court")).toHaveClass("shadow-[0_0_0_4px_var(--em-glow)]");
    fireEvent.click(within(scoreSheet()!).getByRole("button", { name: "Avery and Quinn won 11 to 7" }));

    expect(scoreSheet()).not.toBeInTheDocument();
    expect(within(court(2)).getByRole("button", { name: /^Change the score/ })).toHaveTextContent("7 – 11");
    expect(within(court(2)).getByTestId("courts-mark-2")).toHaveTextContent("W");
    expect(screen.getByText("1 of 2 courts scored")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Save Round/ })).not.toBeInTheDocument();

    // A scored court's score can be changed in its sheet.
    fireEvent.click(within(court(2)).getByRole("button", { name: /^Change the score/ }));
    fireEvent.click(within(scoreSheet()!).getByRole("button", { name: "Morgan and Taylor won 11 to 9" }));
    expect(within(court(2)).getByRole("button", { name: /^Change the score/ })).toHaveTextContent("11 – 9");
  });

  it("asks each Team's points on the pad after 'Past 11', in the sheet", async () => {
    await fillBoth();
    fireEvent.click(within(court(1)).getByRole("button", { name: "Score Court 1" }));
    fireEvent.click(within(scoreSheet()!).getByRole("button", { name: "Past 11, or another score" }));
    expect(within(scoreSheet()!).getByText("What did Sam & Jordan score?")).toBeInTheDocument();
    fireEvent.click(within(scoreSheet()!).getAllByRole("button", { name: "15" })[0]!);
    expect(within(scoreSheet()!).getByText("What did Riley & Casey score?")).toBeInTheDocument();
    fireEvent.click(within(scoreSheet()!).getAllByRole("button", { name: "13" })[0]!);
    expect(within(court(1)).getByRole("button", { name: /^Change the score/ })).toHaveTextContent("15 – 13");
  });

  it("saves every court's Match together once every court is scored, then fills Round 2", async () => {
    matchesReply = () => reply(201, { ok: true, eventMatchesToday: 2, matches: [{ id: "m1" }, { id: "m2" }] });
    await fillBoth();
    await scoreCourt(1, "Sam and Jordan", 7);
    await scoreCourt(2, "Avery and Quinn", 9);

    expect(heading()).toBe("Round 1 · all scored");
    expect(screen.queryByText(/courts scored$/)).not.toBeInTheDocument();
    rosters[autoEvent()] = [...rosters[autoEvent()]!, ...["Drew", "Emery", "Finley", "Harper", "Jules"].map((n) => onRoster(n))];
    await tap("Save Round 1 · 2 Matches");
    await waitFor(() => expect(jest.mocked(global.fetch).mock.calls.filter(([url]) => String(url).startsWith("/api/events/roster")).length).toBeGreaterThan(1));

    expect(await screen.findByTestId("saved-note")).toHaveTextContent("Round 1 saved · 2 Matches");
    expect(sentBatches()).toHaveLength(1);
    expect(sentBatches()[0].matches).toEqual([
      { team1: [{ me: true }, { playerId: "id-Jordan" }], team2: [{ playerId: "id-Riley" }, { playerId: "id-Casey" }], score: { team1: 11, team2: 7 }, keep: false },
      { team1: [{ playerId: "id-Morgan" }, { playerId: "id-Taylor" }], team2: [{ playerId: "id-Avery" }, { playerId: "id-Quinn" }], score: { team1: 9, team2: 11 }, keep: false },
    ]);
    expect(heading()).toBe("Round 2");
    // The Roster grew during Round 1, but the next Round keeps its number of courts; Court 1's losers move down.
    expect(screen.getAllByTestId(/^round-court-/)).toHaveLength(2);
    expect(spotOn(2, 0)).toHaveTextContent("Riley");
    expect(screen.queryByRole("button", { name: "Other Players" })).not.toBeInTheDocument();
  });

  it("shows a possible duplicate in the warning box above Save, and 'Save anyway' keeps the Round", async () => {
    matchesReply = () =>
      reply(409, {
        error: "duplicate_match",
        duplicates: [
          { index: 0, existing: { id: "m9", matchDate: new Date().toISOString(), event: "Tuesday Ladder", recordedBy: "Emery", recordedByYou: false } },
          { index: 1, existing: { id: "m0", matchDate: new Date().toISOString(), event: "Tuesday Ladder", recordedBy: "Emery", recordedByYou: false } },
        ],
      });
    await fillBoth();
    await scoreCourt(1, "Sam and Jordan", 7);
    await scoreCourt(2, "Avery and Quinn", 9);
    await tap("Save Round 1 · 2 Matches");

    // Every court that looks like a duplicate is named, as Save anyway keeps them all.
    expect(await screen.findByText(/^Court 1 · Emery already recorded this Match today at .+, under Tuesday Ladder\.$/)).toBeInTheDocument();
    expect(screen.getByText(/^Court 2 · Emery already recorded this Match today/)).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "View existing match" }).map((a) => a.getAttribute("href"))).toEqual(["/match/m9", "/match/m0"]);
    await tap("Save anyway");
    await waitFor(() => expect(sentBatches()).toHaveLength(2));
    expect(sentBatches()[1].matches.map((m: { keep: boolean }) => m.keep)).toEqual([true, true]);
  });

  it("Undo takes back every Match of the Round and puts it back on the screen, filled in and scored", async () => {
    matchesReply = () => reply(201, { ok: true, eventMatchesToday: 2, matches: [{ id: "m1" }, { id: "m2" }] });
    const who = (name: string, you = false) => ({ playerId: you ? "p-sam" : `id-${name}`, name, you });
    undoReply = () =>
      reply(200, {
        matches: [
          { id: "m2", team1: [who("Morgan"), who("Taylor")], team2: [who("Avery"), who("Quinn")], score: { team1: 9, team2: 11 } },
          { id: "m1", team1: [who("Sam", true), who("Jordan")], team2: [who("Riley"), who("Casey")], score: { team1: 11, team2: 7 } },
        ],
      });
    await fillBoth();
    await scoreCourt(1, "Sam and Jordan", 7);
    await scoreCourt(2, "Avery and Quinn", 9);
    await tap("Save Round 1 · 2 Matches");
    await tap("Undo Round 1");

    await waitFor(() => expect(screen.queryByTestId("saved-note")).not.toBeInTheDocument());
    const undone = jest.mocked(global.fetch).mock.calls.filter(([url]) => url === "/api/matches/undo");
    expect(JSON.parse(undone[0]![1]!.body as string)).toEqual({ matchIds: ["m1", "m2"] });
    expect(heading()).toBe("Round 1 · all scored");
    expect(spotOn(1, 0)).toHaveTextContent(/^Samyou$/);
    expect(spotOn(2, 0)).toHaveTextContent("Morgan");
    expect(within(court(2)).getByRole("button", { name: /^Change the score/ })).toHaveTextContent("9 – 11");
    expect(screen.getByRole("button", { name: "Save Round 1 · 2 Matches" })).toBeInTheDocument();
  });

  it("Undo on Today's newest row puts that Match back on Court 1, with as many courts as before", async () => {
    todays[autoEvent()] = [{ id: "m3", result: "Sam & Jordan beat Riley & Casey 11–7", recordedAt: new Date().toISOString() }];
    const who = (name: string, you = false) => ({ playerId: you ? "p-sam" : `id-${name}`, name, you });
    undoReply = () =>
      reply(200, { matches: [{ id: "m3", team1: [who("Sam", true), who("Jordan")], team2: [who("Riley"), who("Casey")], score: { team1: 11, team2: 7 } }] });
    render(<EnterPage />);
    await pickLayout("Courts");
    await screen.findByText("2 courts");
    await tap(/^1 match(es)? today\. See them$/i);
    await tap("Undo Sam & Jordan beat Riley & Casey 11–7");

    await waitFor(() => expect(spotOn(1, 1)).toHaveTextContent("Jordan"));
    expect(within(court(1)).getByRole("button", { name: /^Change the score/ })).toHaveTextContent("11 – 7");
    expect(screen.getAllByTestId(/^round-court-/)).toHaveLength(2);
  });

  it("after a Round is saved, Undo on Today's newest row puts its Match back under that Round's number", async () => {
    matchesReply = () => reply(201, { ok: true, eventMatchesToday: 2, matches: [{ id: "m1" }, { id: "m2" }] });
    todays[autoEvent()] = [{ id: "m2", result: "Avery & Quinn beat Morgan & Taylor 11–9", recordedAt: new Date().toISOString() }];
    const who = (name: string) => ({ playerId: `id-${name}`, name, you: false });
    undoReply = () =>
      reply(200, { matches: [{ id: "m2", team1: [who("Morgan"), who("Taylor")], team2: [who("Avery"), who("Quinn")], score: { team1: 9, team2: 11 } }] });
    await fillBoth();
    await scoreCourt(1, "Sam and Jordan", 7);
    await scoreCourt(2, "Avery and Quinn", 9);
    await tap("Save Round 1 · 2 Matches");
    await screen.findByRole("heading", { level: 2, name: "Round 2" });
    await tap(/^1 match(es)? today\. See them$/i);
    await tap("Undo Avery & Quinn beat Morgan & Taylor 11–9");

    await waitFor(() => expect(spotOn(1, 0)).toHaveTextContent("Morgan"));
    expect(heading()).toMatch(/^Round 1/);
  });

  it("with Others, puts you on no court", async () => {
    render(<EnterPage />);
    await pickLayout("Courts");
    await tap("Others");
    expect(screen.queryByText("you")).not.toBeInTheDocument();
    expect(within(spotOn(1, 0)).getByRole("button", { name: "Player, being filled" })).toBeInTheDocument();
  });
});

describe("Courts: the next Round fills itself (#155)", () => {
  /** A Roster of ten, you among them: two courts, and two sit out Round 1. */
  const ROSTER = ["Jordan", "Riley", "Casey", "Morgan", "Taylor", "Avery", "Quinn", "Drew", "Emery"];
  const court = (n: number) => screen.getByTestId(`round-court-${n}`);
  const onCourt = (n: number) => within(court(n)).getAllByTestId(/^court-spot-/).map((s) => s.textContent);
  const scoreSheet = () => screen.queryByRole("dialog", { name: /· who won\?$/ });
  const heading = () => screen.getByRole("heading", { level: 2 }).textContent;
  const sittingOut = () => within(screen.getByTestId("sitting-out")).queryAllByTestId("sitting-out-player").map((p) => p.textContent);
  const way = () => within(screen.getByRole("group", { name: "Fill the courts" })).getByRole("button", { pressed: true }).textContent;

  beforeEach(() => {
    recentReply.canRecordForOthers = true;
    rosters[autoEvent()] = [onRoster("Sam", { you: true }), ...ROSTER.map((n) => onRoster(n))];
    matchesReply = () => reply(201, { ok: true, eventMatchesToday: 2, matches: [{ id: "m1" }, { id: "m2" }] });
  });

  async function scoreCourt(n: number, winners: string, losers: number) {
    fireEvent.click(within(court(n)).getByRole("button", { name: /^Score Court \d$|^Change the score/ }));
    fireEvent.click(within(scoreSheet()!).getByRole("button", { name: `${winners} won 11 to ${losers}` }));
  }

  /** Round 1: Sam & Jordan beat Riley & Casey, Avery & Quinn beat Morgan & Taylor, Drew and Emery sitting out; saved. */
  async function saveRoundOne() {
    render(<EnterPage />);
    await pickLayout("Courts");
    for (const name of ROSTER.slice(0, 7)) fireEvent.click(await within(await screen.findByTestId("round-tiles")).findByRole("button", { name }));
    expect(sittingOut()).toEqual(["Drew", "Emery"]);
    await scoreCourt(1, "Sam and Jordan", 7);
    await scoreCourt(2, "Avery and Quinn", 9);
    await tap("Save Round 1 · 2 Matches");
    await screen.findByRole("heading", { level: 2, name: "Round 2" });
  }

  it("fills Round 2 by Winners up: winners up a court, losers down, partners split, who sat out in, the last court's losers out", async () => {
    await saveRoundOne();
    expect(screen.getByRole("heading", { level: 2, name: "Round 2" })).toHaveClass("text-[21px]", "font-extrabold");
    expect(screen.getByRole("button", { name: "Who's playing" })).toBeInTheDocument();
    expect(way()).toBe("Winners up");
    expect(onCourt(1)).toEqual(["Samyou", "Avery", "Jordan", "Quinn"]);
    expect(onCourt(2)).toEqual(["Riley", "Drew", "Casey", "Emery"]);
    expect(screen.getByText("Sitting out")).toHaveClass("text-[14px]", "font-bold");
    expect(sittingOut()).toEqual(["Morgan", "Taylor"]);
    expect(within(screen.getByTestId("sitting-out")).getAllByTestId("sitting-out-player")[0]).toHaveClass("h-9", "rounded-full", "border-2", "text-[15px]", "font-bold");
    expect(screen.getByText("Morgan and Taylor play first in Round 3. Tap a name to change it.")).toHaveClass("text-[14px]");
    // No − or + after Round 1: the number of courts stays.
    expect(screen.queryByRole("button", { name: "One court more" })).not.toBeInTheDocument();
    // Recording for is settled in Round 1, and the count waits for a score, so three courts fit.
    expect(screen.queryByRole("group", { name: "Recording for" })).not.toBeInTheDocument();
    expect(screen.queryByText(/courts scored$/)).not.toBeInTheDocument();
    await scoreCourt(1, "Sam and Avery", 5);
    expect(screen.getByText("1 of 2 courts scored")).toBeInTheDocument();
  });

  it("fills the courts again with Same or Shuffle, and back with Winners up", async () => {
    await saveRoundOne();
    await tap("Same");
    expect(way()).toBe("Same");
    expect(onCourt(1)).toEqual(["Samyou", "Jordan", "Riley", "Casey"]);
    expect(onCourt(2)).toEqual(["Morgan", "Taylor", "Avery", "Quinn"]);
    expect(sittingOut()).toEqual(["Drew", "Emery"]);

    await tap("Shuffle");
    expect(way()).toBe("Shuffle");
    expect([...onCourt(1), ...onCourt(2)].sort()).toEqual(["Avery", "Casey", "Drew", "Emery", "Jordan", "Quinn", "Riley", "Samyou"]);
    expect(sittingOut()).toEqual(["Morgan", "Taylor"]);

    await tap("Winners up");
    expect(onCourt(1)).toEqual(["Samyou", "Avery", "Jordan", "Quinn"]);
  });

  it("sits out a tapped name, and a Player sitting out goes into the glowing spot", async () => {
    await saveRoundOne();
    await tap("Clear Jordan");

    expect(heading()).toBe("Round 2 · who plays here?");
    expect(screen.getByRole("button", { name: "Find or add" })).toBeInTheDocument();
    expect(sittingOut()).toEqual(["Jordan", "Morgan", "Taylor"]);
    for (const pill of within(screen.getByTestId("sitting-out")).getAllByRole("button")) expect(pill).toHaveClass("border-dashed");
    expect(screen.getByText("Tap a name for the glowing spot. Someone from another court moves here, and their old spot glows next.")).toBeInTheDocument();
    expect(within(within(court(1)).getByTestId("court-spot-2")).getByRole("button", { name: "Player, being filled" })).toBeInTheDocument();

    fireEvent.click(within(screen.getByTestId("sitting-out")).getByRole("button", { name: "Morgan" }));
    expect(onCourt(1)).toEqual(["Samyou", "Avery", "Morgan", "Quinn"]);
    expect(sittingOut()).toEqual(["Jordan", "Taylor"]);
    expect(heading()).toBe("Round 2");
  });

  it("moves a Player tapped on another court into the glowing spot, and their old spot glows next", async () => {
    await saveRoundOne();
    await tap("Clear Jordan");
    await tap("Move Riley to Court 1");

    expect(onCourt(1)).toEqual(["Samyou", "Avery", "Riley", "Quinn"]);
    expect(within(within(court(2)).getByTestId("court-spot-0")).getByRole("button", { name: "Player, being filled" })).toBeInTheDocument();
    expect(screen.getByText("Riley moved to Court 1. Tap a name for Court 2's glowing spot.")).toBeInTheDocument();
    fireEvent.click(within(screen.getByTestId("sitting-out")).getByRole("button", { name: "Jordan" }));
    expect(onCourt(2)).toEqual(["Jordan", "Drew", "Casey", "Emery"]);
  });

  it("opens the Roster from Who's playing, and fills the courts again from who's on it", async () => {
    await saveRoundOne();
    await tap("Who's playing");
    const sheet = await screen.findByRole("dialog", { name: /Roster/ });
    fireEvent.click(within(sheet).getByRole("button", { name: "Remove Morgan" }));
    await waitFor(() => expect(sittingOut()).toEqual(["Taylor"]));
    expect([...onCourt(1), ...onCourt(2)]).not.toContain("Morgan");
  });

  it("keeps the Round, its courts and who sits out, when the screen opens again", async () => {
    await saveRoundOne();
    await tap("Clear Jordan");
    cleanup();

    render(<EnterPage />);
    expect(await screen.findByRole("heading", { level: 2, name: "Round 2 · who plays here?" })).toBeInTheDocument();
    expect(onCourt(2)).toEqual(["Riley", "Drew", "Casey", "Emery"]);
    expect(sittingOut()).toEqual(["Jordan", "Morgan", "Taylor"]);
  });

  it("keeps a Round recorded for Others as it was when the screen opens again", async () => {
    const p = (name: string) => ({ kind: "player", id: `id-${name}`, name });
    const court = (names: string[]) => ({ recordingFor: "others", slots: names.map(p), scores: [null, null] });
    const day = clubDayKey(new Date());
    window.localStorage.setItem("vector.enter.recordingFor", JSON.stringify({ day, value: "others" }));
    window.localStorage.setItem("vector.enter.layout", "courts");
    const round = {
      number: 2,
      courts: [court(["Jordan", "Riley", "Casey", "Morgan"]), court(["Taylor", "Avery", "Quinn", "Drew"])],
      fill: { way: "winners", sittingOut: [p("Emery")], before: [court(["Jordan", "Casey", "Riley", "Morgan"]), court(["Taylor", "Quinn", "Avery", "Drew"])], satOutBefore: [], satOut: {} },
    };
    window.localStorage.setItem("vector.enter.round", JSON.stringify({ day, value: { [nameKey(autoEvent())]: round } }));
    render(<EnterPage />);

    expect(await screen.findByRole("heading", { level: 2, name: "Round 2" })).toBeInTheDocument();
    await waitFor(() => expect(onCourt(1)).toEqual(["Jordan", "Riley", "Casey", "Morgan"]));
    expect(sittingOut()).toEqual(["Emery"]);
  });

  it("drops the Round's Saved note when the Event changes, each Event having its own Round", async () => {
    await saveRoundOne();
    expect(screen.getByTestId("saved-note")).toBeInTheDocument();
    await openEvents();
    await tap("No Event");
    await waitFor(() => expect(heading()).toBe("Round 1"));
    expect(screen.queryByTestId("saved-note")).not.toBeInTheDocument();
  });

  it("counts who sat out, so Round 3 sits out those who sat out least", async () => {
    matchesReply = () => reply(201, { ok: true, eventMatchesToday: 2, matches: [{ id: "m3" }, { id: "m4" }] });
    await saveRoundOne();
    // Round 2: Sam & Avery beat Jordan & Quinn, Riley & Drew beat Casey & Emery.
    await scoreCourt(1, "Sam and Avery", 5);
    await scoreCourt(2, "Riley and Drew", 5);
    await tap("Save Round 2 · 2 Matches");
    await screen.findByRole("heading", { level: 2, name: "Round 3" });
    // Drew and Emery sat out Round 1, Morgan and Taylor Round 2: Casey and Quinn, who never did, sit out.
    expect(sittingOut()).toEqual(["Quinn", "Casey"]);
  });
});

describe("Type: a whole round, reviewed and submitted together", () => {
  const p = (name: string) => ({ kind: "player", id: `id-${name}`, name });
  const ME = { kind: "me", name: "Sam" };
  type Read = { written: string; player: object | null; unsure: boolean; guesses: object[] };
  const ok = (name: string): Read => ({ written: name.toLowerCase(), player: p(name), unsure: false, guesses: [] });
  const we: Read = { written: "me", player: ME, unsure: false, guesses: [] };
  const unsure = (written: string, ...guesses: string[]): Read => ({ written, player: null, unsure: true, guesses: guesses.map(p) });
  const unknown = (written: string): Read => ({ written, player: null, unsure: false, guesses: [] });
  const match = (names: Read[], scores: (number | null)[] = [11, 7]) => ({ names, scores });
  const reading = (matches: object[], canRecordForOthers = true) =>
    reply(200, { matches, recorder: { playerId: "id-Sam", name: "Sam", canRecordForOthers } });

  const MINE = match([we, ok("Jordan"), ok("Riley"), ok("Casey")]);
  const OTHERS = match([ok("Morgan"), ok("Taylor"), ok("Avery"), ok("Quinn")], [9, 11]);
  const TEXT = "me & jordan beat riley & casey 11-7\nmorgan & taylor lost to avery & quinn 11-9";

  const textbox = () => screen.getByRole("textbox", { name: "Round results" });
  const card = (n: number) => within(screen.getByRole("region", { name: `Match ${n}` }));
  const picker = () => within(screen.getByRole("dialog"));
  const readsSent = () =>
    (global.fetch as jest.Mock).mock.calls
      .filter(([url]: [string]) => url === "/api/matches/read")
      .map(([, init]: [string, RequestInit]) => JSON.parse(init.body as string));

  async function type(text = TEXT) {
    render(<EnterPage />);
    await tap("Type a round");
    fireEvent.change(textbox(), { target: { value: text } });
    await tap("Read Matches");
  }
  async function reviewing(matches: object[], canRecordForOthers = true) {
    readReply = () => reading(matches, canRecordForOthers);
    await type();
    await screen.findByRole("heading", { name: /^Check / });
  }

  it("offers a Guest at the limit to add their email when a typed round is refused (#63)", async () => {
    mockGuest = true;
    matchesReply = () => reply(403, { error: "guest_limit", message: "You can record 1 more Match today as a Guest, and this is 2." });
    await reviewing([MINE, OTHERS]);
    await tap("Save 2 Matches");

    expect(await screen.findByRole("alert")).toHaveTextContent("You can record 1 more Match today as a Guest");
    await tap("Add your email");
    expect(screen.getByRole("dialog", { name: "Add your email" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Check 2 Matches" })).toBeInTheDocument();
  });

  it("goes from a typed round to a submitted batch, and 'Record more' starts the next one", async () => {
    await reviewing([MINE, OTHERS]);
    expect(readsSent()).toEqual([{ text: TEXT, event: autoEvent() }]);
    expect(screen.getByRole("heading", { name: "Check 2 Matches" })).toBeInTheDocument();
    expect(screen.getByTestId("match-1-team-1")).toHaveAttribute("data-result", "won");
    expect(screen.getByTestId("match-1-team-1")).toHaveTextContent("Sam (you)&JordanWON11");
    expect(screen.getByTestId("match-2-team-1")).toHaveTextContent("Morgan&TaylorLOST9");

    await tap("Save 2 Matches");
    expect(await screen.findByText("2 Matches saved")).toBeInTheDocument();
    expect(sentBatches()).toEqual([
      {
        event: autoEvent(),
        // The phone's time zone, for a Club this Match starts (#83).
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        matches: [
          {
            team1: [{ me: true }, { playerId: "id-Jordan" }],
            team2: [{ playerId: "id-Riley" }, { playerId: "id-Casey" }],
            score: { team1: 11, team2: 7 },
            keep: false,
          },
          {
            team1: [{ playerId: "id-Morgan" }, { playerId: "id-Taylor" }],
            team2: [{ playerId: "id-Avery" }, { playerId: "id-Quinn" }],
            score: { team1: 9, team2: 11 },
            keep: false,
          },
        ],
      },
    ]);

    await tap("Record more");
    expect(textbox()).toHaveValue("");
    await tap("‹ Back");
    expect(eventButton()).toHaveTextContent(autoEvent());
  });

  it("reviews a single Match the same way", async () => {
    await reviewing([MINE], false);
    expect(screen.getByRole("heading", { name: "Check your Match" })).toBeInTheDocument();
    await tap("Save 1 Match");
    expect(await screen.findByText("Sam & Jordan beat Riley & Casey 11–7")).toBeInTheDocument();
  });

  it("offers a new Player's Invite after a typed round too (#69)", async () => {
    matchesReply = () =>
      reply(201, { ok: true, eventMatchesToday: 4, matches: [{ id: "m1" }], newPlayers: [{ id: "new-1", displayName: "Harper" }] });
    await reviewing([MINE], false);
    await tap("Save 1 Match");
    await tap("Give Harper their Invite");

    expect(await screen.findByRole("img", { name: "QR code for Harper's Invite" })).toBeInTheDocument();
  });

  it("names every Player of a typed round that started a Club, once each (#101)", async () => {
    matchesReply = () =>
      reply(201, { ok: true, eventMatchesToday: 2, matches: [{ id: "m1" }], clubStarted: { id: "club-new", name: "Sam's games" } });
    const AGAIN = match([we, ok("Riley"), ok("Jordan"), ok("Morgan")]);
    await reviewing([MINE, AGAIN]);
    await tap("Save 2 Matches");
    expect(
      await screen.findByText(/^So Jordan, Riley, Casey and Morgan can join and see their stats/),
    ).toBeInTheDocument();
  });

  it("opens the slides at a New Player's first Done after a typed round too (#102)", async () => {
    matchesReply = () => reply(201, { ok: true, eventMatchesToday: 2, matches: [{ id: "m1" }], matchesToRating: 3 });
    await reviewing([MINE, OTHERS]);
    await tap("Save 2 Matches");
    fireEvent.click(await screen.findByRole("link", { name: "Done" }));
    const slides = within(screen.getByRole("region", { name: "What comes next" }));
    expect(slides.getByRole("heading", { name: "Your Matches are in" })).toBeInTheDocument();
    expect(slides.getByText("2 Matches saved")).toBeInTheDocument();
  });

  it("says how to type a Match and that nothing is recorded yet, and hints at the rest of the line", async () => {
    render(<EnterPage />);
    await tap("Type a round");
    expect(textbox()).toHaveAccessibleDescription(/One Match per line.*Nothing is recorded until you check it and save/);
    expect(screen.getByText("me & Partner defeated Player3 & Player4 11-7")).toBeInTheDocument();
    fireEvent.change(textbox(), { target: { value: "me & Jordan beat" } });
    fireEvent.change(textbox(), { target: { value: "me & Jordan beat " } });
    expect(screen.getByText("Player3 & Player4 11-7")).toBeInTheDocument();
  });

  it("keeps the text when it can't be read, and ignores an answer after going back", async () => {
    readReply = () => reply(422, { error: "no_matches", message: "No Matches found in this text." });
    await type("nice weather");
    expect(await screen.findByRole("alert")).toHaveTextContent("No Matches found in this text.");
    expect(textbox()).toHaveValue("nice weather");

    let answer!: (r: Response) => void;
    readReply = () => new Promise((resolve) => (answer = resolve));
    await tap("Read Matches");
    expect(screen.getByRole("button", { name: "Reading…" })).toBeDisabled();
    await tap("‹ Back");
    answer(await reading([MINE]));
    expect(await screen.findByRole("heading", { name: "Who's your partner?" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /^Check / })).not.toBeInTheDocument();
  });

  it("fixes an unsure name in one tap, and leads to the first problem", async () => {
    await reviewing([MINE, match([ok("Morgan"), unsure("finn", "Finley", "Finnick"), ok("Avery"), ok("Quinn")])]);
    expect(card(2).getByRole("button", { name: "Who is finn?" })).toHaveTextContent("finn?");
    expect(card(2).getByText("Check “finn”. Did you mean:")).toBeInTheDocument();
    await tap("Fix 1 Match to save");
    expect(screen.getByRole("region", { name: "Match 2" })).toHaveFocus();

    fireEvent.click(card(2).getByRole("button", { name: "Finley" }));
    expect(screen.getByTestId("match-2-team-1")).toHaveTextContent("Morgan&Finley");
    expect(screen.getByRole("button", { name: "Save 2 Matches" })).toBeEnabled();
  });

  it("asks about a name only someone elsewhere in the Club has, saying when they last played", async () => {
    const ed = {
      written: "ed",
      player: null,
      unsure: true,
      guesses: [p("Ed")],
      outside: { "id-Ed": { at: "2025-03-04T01:00:00.000Z", event: "Tuesday Ladder" } },
    };
    await reviewing([MINE, match([ok("Morgan"), ed, ok("Avery"), ok("Quinn")])]);
    expect(card(2).getByText("“ed” isn’t on the Roster or among recent Players. Did you mean:")).toBeInTheDocument();
    expect(card(2).getByRole("button", { name: "New Player" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Fix 1 Match to save" })).toBeInTheDocument();

    fireEvent.click(card(2).getByRole("button", { name: "Who is ed?" }));
    const guess = within(picker().getByRole("region", { name: "Best guesses" })).getByRole("button");
    expect(guess).toHaveTextContent("Edlast played Mar 3, 2025 · Tuesday Ladder");
    await tap("Cancel");

    fireEvent.click(card(2).getByRole("button", { name: "Ed · last played Mar 3, 2025 · Tuesday Ladder" }));
    expect(screen.getByTestId("match-2-team-1")).toHaveTextContent("Morgan&Ed");
    expect(screen.getByRole("button", { name: "Save 2 Matches" })).toBeEnabled();
  });

  it("offers best guesses, the Roster, recent Players, then search, for any name", async () => {
    rosters = { [autoEvent()]: [onRoster("Morgan"), onRoster("Drew"), onRoster("Sam", { you: true })] };
    await reviewing([match([ok("Morgan"), unsure("finn", "Finley"), ok("Avery"), ok("Quinn")])]);
    fireEvent.click(card(1).getByRole("button", { name: "Who is finn?" }));
    const names = (group: string) =>
      within(picker().getByRole("region", { name: group }))
        .getAllByRole("button")
        .map((b) => b.textContent);
    expect(names("Best guesses")).toEqual(["Finley"]);
    await waitFor(() => expect(names("On the Roster")).toEqual(["Drew", "Sam (you)"])); // Morgan is in the Match
    expect(names("Recent Players")).toEqual(["Jordan", "Riley", "Casey"]);

    fireEvent.change(picker().getByRole("searchbox"), { target: { value: "tay" } });
    fireEvent.click(await picker().findByRole("button", { name: /Taylor/ }));
    expect(screen.getByTestId("match-1-team-1")).toHaveTextContent("Morgan&Taylor");
  });

  it("adds a written name as a new Player in one tap when nobody looks like it (#99)", async () => {
    await reviewing([match([we, unknown("Quill"), ok("Riley"), ok("Casey")])]);
    fireEvent.click(card(1).getByRole("button", { name: "New Player" }));

    await waitFor(() => expect(screen.getByTestId("match-1-team-1")).toHaveTextContent("Sam (you)&Quillnew"));
    expect(screen.queryByText("Add “Quill” as a new Player?")).not.toBeInTheDocument();
    await tap("Save 1 Match");
    expect(sentBatches()[0].matches[0].team1[1]).toEqual({ name: "Quill", confirmed: true });
  });

  it("waits for a tap when the look-alike search fails, never adding the name by itself (#99)", async () => {
    await reviewing([match([we, unknown("Quill"), ok("Riley"), ok("Casey")])]);
    const inner = global.fetch;
    global.fetch = jest.fn((url: string, init?: RequestInit) =>
      url.startsWith("/api/players/search") ? Promise.reject(new Error("offline")) : inner(url, init),
    ) as jest.Mock;
    fireEvent.click(card(1).getByRole("button", { name: "New Player" }));

    expect(await picker().findByText("Couldn’t look for Players with this name.")).toBeInTheDocument();
    expect(screen.getByTestId("match-1-team-1")).toHaveTextContent("Sam (you)&Quill?"); // still unsettled
    await tap("Add “Quill” as a new Player");
    expect(screen.getByTestId("match-1-team-1")).toHaveTextContent("Sam (you)&Quillnew");
  });

  it("adds a name typed in the review picker in one tap (#99)", async () => {
    await reviewing([match([we, unknown("zz"), ok("Riley"), ok("Casey")])]);
    fireEvent.click(card(1).getByRole("button", { name: "Who is zz?" }));
    fireEvent.change(picker().getByRole("searchbox"), { target: { value: "Quill" } });
    await tap("Add “Quill” as a new Player");

    expect(screen.getByTestId("match-1-team-1")).toHaveTextContent("Sam (you)&Quillnew");
  });

  it("confirms a new name once for every card, after the look-alike warning", async () => {
    CLUB.push(...players("Zeddie"));
    try {
      await reviewing([
        match([we, unknown("zed"), ok("Riley"), ok("Casey")]),
        match([ok("Morgan"), ok("Taylor"), unknown("Zed"), ok("Quinn")]),
      ]);
      expect(card(1).getByText("“zed” isn’t a Player here")).toBeInTheDocument();
      fireEvent.click(card(1).getByRole("button", { name: "New Player" }));
      expect(picker().getByText("Looking for Players with this name…")).toBeInTheDocument();
      expect(await picker().findByText(/already exist/)).toBeInTheDocument();
      expect(picker().getByRole("button", { name: /Zeddie/ })).toBeInTheDocument();
      await tap("No, add “Zed” as a new Player");

      await tap("Save 2 Matches");
      const [batch] = sentBatches();
      expect(batch.matches[0].team1[1]).toEqual({ name: "Zed", confirmed: true });
      expect(batch.matches[1].team2[0]).toEqual({ name: "Zed", confirmed: true });
      await screen.findByText("2 Matches saved");
    } finally {
      CLUB.pop();
    }
  });

  it("enters a missing score from the pad, never a keyboard", async () => {
    await reviewing([match([we, ok("Jordan"), ok("Riley"), ok("Casey")], [null, null])]);
    await tap("Enter the score");
    expect(screen.getByRole("dialog", { name: "Score for Sam & Jordan" })).toBeInTheDocument();
    await tap("Other");
    for (const key of ["1", "8"]) fireEvent.click(picker().getByRole("button", { name: key }));
    await tap("OK");
    expect(screen.getByRole("dialog", { name: "Score for Riley & Casey" })).toBeInTheDocument();
    fireEvent.click(picker().getByRole("button", { name: "14" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByTestId("match-1-team-1")).toHaveTextContent("WON18");
  });

  it("drops a card with Undo, and adds a blank one filled from the name grid", async () => {
    await reviewing([MINE, OTHERS]);
    await tap("Drop Match 2");
    expect(screen.getByText("Match 2 dropped")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save 1 Match" })).toBeInTheDocument();
    await tap("Undo dropping Match 2");
    expect(screen.getByRole("button", { name: "Save 2 Matches" })).toBeInTheDocument();

    await tap("+ Add a Match");
    expect(screen.getByRole("button", { name: "Fill in the Match to save" })).toBeInTheDocument();
    for (const name of ["Jordan", "Casey", "Morgan", "Riley"]) fireEvent.click(card(3).getByRole("button", { name }));
    fireEvent.click(card(3).getByRole("button", { name: "15" }));
    fireEvent.click(card(3).getByRole("button", { name: "4" }));
    expect(screen.getByTestId("match-3-team-1")).toHaveTextContent("Jordan&CaseyWON15");
    expect(screen.getByRole("button", { name: "Save 3 Matches" })).toBeEnabled();
  });

  it("tells a Player why they can't record a Match they didn't play in", async () => {
    await reviewing([MINE, OTHERS], false);
    expect(card(2).getByText(/You didn’t play in this Match. Only a Scorekeeper or an Admin can record it/)).toBeInTheDocument();
    await tap("Drop Match 2");
    expect(screen.getByRole("button", { name: "Save 1 Match" })).toBeEnabled();
  });

  it("shows what the server refused on its card, and saves nothing until it's settled", async () => {
    matchesReply = () =>
      reply(409, {
        error: "duplicate_match",
        duplicates: [
          { index: 1, existing: { id: "m9", matchDate: new Date().toISOString(), event: null, recordedBy: "Drew", recordedByYou: false } },
        ],
      });
    await reviewing([MINE, OTHERS]);
    await tap("Save 2 Matches");
    expect(await card(2).findByText(/^Drew already recorded this Match today/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Fix 1 Match to save" })).toBeInTheDocument();

    matchesReply = () => reply(201, { ok: true, eventMatchesToday: 1 });
    await tap("Drop Match 2");
    await tap("Save 1 Match");
    expect(await screen.findByText("Sam & Jordan beat Riley & Casey 11–7")).toBeInTheDocument();
  });

  describe("probable duplicates", () => {
    const earlier = { id: "m9", matchDate: new Date().toISOString(), event: null, recordedBy: "Drew", recordedByYou: false };
    const checksSent = () => (global.fetch as jest.Mock).mock.calls.filter(([url]: [string]) => url === "/api/matches/check").length;

    it("shows on the card before submitting, and Keep submits it anyway", async () => {
      checkReply = () => reply(200, { duplicates: [{ index: 1, existing: earlier }] });
      await reviewing([MINE, OTHERS]);
      expect(await card(2).findByText(/^Drew already recorded this Match today at /)).toBeInTheDocument();
      expect(card(2).getAllByRole("button", { name: "Drop Match 2" })).toHaveLength(1);
      await tap("Fix 1 Match to save");
      expect(sentBatches()).toEqual([]);

      await tap("Keep Match 2");
      expect(card(2).queryByText(/already recorded/)).not.toBeInTheDocument();
      expect(card(2).getByText("Match 2 · Kept")).toBeInTheDocument();
      await tap("Save 2 Matches");
      await screen.findByText("2 Matches saved");
      expect(sentBatches()[0].matches.map((m: { keep: boolean }) => m.keep)).toEqual([false, true]);
      expect(checksSent()).toBe(1);
    });

    it("flags two cards that match each other, and Drop settles it", async () => {
      await reviewing([MINE, MINE]);
      expect(card(2).getByText("Same as Match 1.")).toBeInTheDocument();
      await tap("Drop Match 2");
      expect(screen.getByRole("button", { name: "Save 1 Match" })).toBeEnabled();
    });

    it("checks again under another Event, and when a Match changes", async () => {
      checkReply = ({ event }) => reply(200, { duplicates: event === "Sat Social" ? [{ index: 0, existing: earlier }] : [] });
      await reviewing([MINE]);
      await waitFor(() => expect(checksSent()).toBe(1));
      await openEvents();
      await tap(/^Sat Social/);
      expect(await card(1).findByText(/^Drew already recorded/)).toBeInTheDocument();

      checkReply = () => reply(200, { duplicates: [] });
      await tap("Change the score of Riley & Casey");
      fireEvent.click(picker().getByRole("button", { name: "4" }));
      expect(card(1).queryByText(/already recorded/)).not.toBeInTheDocument();
      await waitFor(() => expect(checksSent()).toBe(3));
    });

    it("doesn't stop anything when the check fails: submitting checks again", async () => {
      checkReply = () => reply(500, { error: "Failed" });
      await reviewing([MINE, OTHERS]);
      await waitFor(() => expect(checksSent()).toBe(1));
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      await tap("Save 2 Matches");
      expect(await screen.findByText("2 Matches saved")).toBeInTheDocument();
    });
  });

  it("changes the Event once for the whole batch, and shows the text", async () => {
    await reviewing([MINE, OTHERS]);
    await tap("Show text");
    expect(screen.getByTestId("source-text")).toHaveTextContent(TEXT.replace("\n", " "));
    await openEvents();
    await tap(/^Sat Social/);
    expect(eventButton()).toHaveTextContent("Sat Social");
    await tap("Save 2 Matches");
    await screen.findByText("2 Matches saved");
    expect(sentBatches()[0].event).toBe("Sat Social");
  });

  it("never says Submit: not on a button, in a message, or in a name for screen readers (#145)", async () => {
    const saysSubmit = () => {
      const words = [document.body.textContent ?? ""];
      for (const el of document.querySelectorAll("[aria-label], [aria-description], [placeholder], [title]")) {
        for (const a of ["aria-label", "aria-description", "placeholder", "title"]) words.push(el.getAttribute(a) ?? "");
      }
      return words.filter((w) => /submit/i.test(w));
    };
    const { unmount } = render(<EnterPage />);
    await recordMatch();
    expect(saysSubmit()).toEqual([]);
    await pickLayout("Tray");
    expect(saysSubmit()).toEqual([]);
    unmount();

    await reviewing([MINE, match([ok("Morgan"), ok("Taylor"), ok("Avery"), ok("Quinn")], [11, 11])]);
    expect(screen.getByRole("button", { name: "Fix 1 Match to save" })).toBeInTheDocument();
    expect(saysSubmit()).toEqual([]);
    await tap("‹ Back");
    expect(screen.getByRole("dialog", { name: "Discard 2 Matches?" })).toHaveTextContent("They haven’t been saved.");
    expect(saysSubmit()).toEqual([]);
    await tap("Discard");
    expect(textbox()).not.toHaveAccessibleDescription(/submit/i);
    expect(saysSubmit()).toEqual([]);
  });

  describe("leaving with Matches unsubmitted", () => {
    const prompt = () => screen.queryByRole("dialog", { name: "Discard 2 Matches?" });

    it("asks first, and keeps the text for another try", async () => {
      await reviewing([MINE, OTHERS]);
      await tap("‹ Back");
      expect(prompt()).toBeInTheDocument();
      await tap("Keep checking");
      expect(screen.getByRole("heading", { name: "Check 2 Matches" })).toBeInTheDocument();

      await tap("‹ Back");
      await tap("Discard");
      expect(textbox()).toHaveValue(TEXT);
      expect(sentBatches()).toEqual([]);
    });

    it("asks on the phone's Back, on reloading, and before following a link", async () => {
      const followed = jest.fn((e: Event) => e.preventDefault());
      const link = document.body.appendChild(document.createElement("a"));
      link.href = "/stats";
      link.addEventListener("click", followed);
      try {
        await reviewing([MINE, OTHERS]);
        fireEvent.popState(window);
        expect(prompt()).toBeInTheDocument();
        await tap("Keep checking");

        const unload = new Event("beforeunload", { cancelable: true });
        window.dispatchEvent(unload);
        expect(unload.defaultPrevented).toBe(true);

        fireEvent.click(link);
        expect(followed).not.toHaveBeenCalled();
        await tap("Discard");
        expect(followed).toHaveBeenCalledTimes(1);
      } finally {
        link.remove();
      }
    });

    it("doesn't ask when every card is dropped", async () => {
      await reviewing([MINE, OTHERS]);
      await tap("Drop Match 1");
      await tap("Drop Match 2");
      expect(screen.getByRole("button", { name: "No Matches to save" })).toBeDisabled();
      await tap("‹ Back");
      expect(textbox()).toBeInTheDocument();
    });
  });
});

describe("adding an email to a Guest (#63)", () => {
  beforeEach(() => {
    mockGuest = true;
  });

  /** From an open sheet: the email, the code, and the answer. */
  async function addEmailInSheet(code = "123456") {
    const sheet = screen.getByRole("dialog", { name: "Add your email" });
    fireEvent.change(within(sheet).getByRole("textbox", { name: "Email" }), { target: { value: "sam@example.com" } });
    fireEvent.click(within(sheet).getByRole("button", { name: "Email me a code" }));
    const first = await within(sheet).findByRole("textbox", { name: "Digit 1" });
    fireEvent.change(first, { target: { value: code } });
  }

  it("gently offers it once, after a Guest's first Match is saved", async () => {
    render(<EnterPage />);
    await recordMatch();
    await tap("Save Match");

    await screen.findByRole("heading", { name: "Saved" });
    expect(screen.getByText("Add your email to keep your Account if you lose your phone.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add your email" })).toBeInTheDocument();

    await tap("Record another");
    await recordMatch();
    await tap("Save Match");

    // Offered once: the next save stays on the entry screen (#150).
    await screen.findByTestId("saved-note");
    expect(screen.queryByRole("heading", { name: "Saved" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add your email" })).not.toBeInTheDocument();
  });

  it("doesn't offer it to an Account that has an email", async () => {
    mockGuest = false;
    render(<EnterPage />);
    await recordMatch();
    await tap("Save Match");

    await screen.findByTestId("saved-note");
    expect(screen.queryByRole("button", { name: "Add your email" })).not.toBeInTheDocument();
  });

  it("checks the code, signs the phone in to the Account, and leaves the screen as it was", async () => {
    matchesReply = () => reply(403, { error: "guest_limit", message: "A Guest can record 3 Matches a day." });
    render(<EnterPage />);
    await recordMatch();
    await tap("Save Match");
    await screen.findByRole("alert");
    await tap("Add your email");

    await addEmailInSheet();

    const sheet = screen.getByRole("dialog", { name: "Add your email" });
    expect(await within(sheet).findByText("Your email is added. Sign in with it on any phone or computer.")).toBeInTheDocument();
    const sent = (global.fetch as jest.Mock).mock.calls.filter(([url]) => url.startsWith("/api/account/email"));
    expect(sent.map(([url, init]) => [url, JSON.parse(init.body)])).toEqual([
      ["/api/account/email/code", { email: "sam@example.com" }],
      ["/api/account/email", { email: "sam@example.com", code: "123456" }],
    ]);
    expect(mockSignIn).toHaveBeenCalledWith("email-link", { token: "tok-1", redirect: false });

    fireEvent.click(within(sheet).getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog", { name: "Add your email" })).not.toBeInTheDocument();
    // The Match is still there, and the limit's message has gone: submitting sends the same Match.
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    matchesReply = () => reply(201, { ok: true, eventMatchesToday: 4, matches: [{ id: "m1" }] });
    await tap("Save Match");
    await screen.findByRole("heading", { name: "Saved" });
    const [first, again] = sentBatches();
    expect(again).toEqual(first);
  });

  it("says when the code didn't work, and lets them try again", async () => {
    addEmailReply = () => reply(400, { error: "That code didn't work. Check it, or send a new one." });
    render(<EnterPage />);
    await recordMatch();
    await tap("Save Match");
    await screen.findByRole("heading", { name: "Saved" });
    await tap("Add your email");

    await addEmailInSheet("000000");

    const sheet = screen.getByRole("dialog", { name: "Add your email" });
    expect(await within(sheet).findByText("That code didn't work. Check it, or send a new one.")).toBeInTheDocument();
    expect(within(sheet).getByRole("textbox", { name: "Digit 1" })).toHaveValue("");
    expect(mockSignIn).not.toHaveBeenCalled();
  });
});
