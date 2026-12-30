/**
 * A Match's page (#135, docs/design.md › A Match's page): the top bar titled "Match" with Back,
 * the Event and date, the scoreboard, Recorded by and See the Matchup, with the tab bar under it.
 * Who can open it stays as before. At the bottom, the one thing the Player can do on it, and while a
 * Dispute is open, a Warning notice with Accept for the Recorder (#136). Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const push = jest.fn();
const back = jest.fn();
const replace = jest.fn();
const refresh = jest.fn();
const redirect = jest.fn((to: string) => {
  throw new Error(`redirect:${to}`);
});
jest.mock("next/navigation", () => ({
  useRouter: () => ({ push, back, replace, refresh }),
  usePathname: () => "/match/m-1",
  redirect: (to: string) => redirect(to),
}));
jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/db", () => ({
  prisma: {
    match: { findUnique: jest.fn() },
    ratingSnapshot: { findMany: jest.fn(), findFirst: jest.fn() },
  },
}));
jest.mock("@/lib/services/open-club", () => ({ seesClub: jest.fn(), actsAsAdminOf: jest.fn() }));
jest.mock("@/lib/services/disputes", () => ({ getOpenDispute: jest.fn(), BARRING_DISPUTES: {} }));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { seesClub, actsAsAdminOf } from "@/lib/services/open-club";
import { getOpenDispute } from "@/lib/services/disputes";
import MatchPage from "./page";

const NOW = new Date("2026-12-30T17:00:00Z");
const classesOf = (el: Element) => el.className.split(/\s+/);

const PLAYERS = {
  riley: { id: "p-riley", displayName: "Riley Chen", userId: "u-riley" },
  jo: { id: "p-jo", displayName: "Jo Park", userId: "u-jo" },
  lee: { id: "p-lee", displayName: "Lee Ortiz", userId: null },
  kit: { id: "p-kit", displayName: "Kit Moss", userId: "u-kit" },
};
/** Each Player's Rating before this Match and after it. */
const RATINGS: Record<string, [number, number]> = {
  "p-riley": [1000, 1012],
  "p-jo": [990, 1001],
  "p-lee": [1005, 995],
  "p-kit": [980, 971],
};

type Snapshot = { playerId: string; matchId: string; runId: string; matchDate: Date; rating: number; match: { createdAt: Date } };

/**
 * The Rating snapshots, a small fake of the table: each Match keeps one per Player, from the run
 * that last replayed it. By default the four played Match m-0 earlier the same day, replayed by an
 * older run, and this Match by the newest.
 */
let snapshots: Snapshot[] = [];
function playedBefore(ratingOf: (playerId: string) => number | null, matchId = "m-0", runId = "run-old") {
  return Object.keys(RATINGS).flatMap((playerId) => {
    const rating = ratingOf(playerId);
    return rating == null ? [] : [{ playerId, matchId, runId, matchDate: new Date("2026-12-21T17:00:00Z"), rating, match: { createdAt: new Date("2026-12-21T15:00:00Z") } }];
  });
}
const thisMatch = (): Snapshot[] =>
  Object.entries(RATINGS).map(([playerId, [, after]]) => ({
    playerId, matchId: "m-1", runId: "run-new", matchDate: new Date("2026-12-21T17:00:00Z"), rating: after, match: { createdAt: new Date("2026-12-30T15:42:00Z") },
  }));

/** Whether a snapshot meets a Prisma-style where: equals, lt, not, OR, and the Match's createdAt. */
function meets(row: Record<string, unknown>, where: Record<string, unknown>): boolean {
  return Object.entries(where).every(([key, want]) => {
    if (key === "OR") return (want as Record<string, unknown>[]).some((w) => meets(row, w));
    const have = row[key];
    if (want instanceof Date) return have instanceof Date && have.getTime() === want.getTime();
    if (want && typeof want === "object") {
      const w = want as Record<string, unknown>;
      if ("lt" in w) return (have as Date) < (w.lt as Date);
      if ("not" in w) return have !== w.not;
      return meets(have as Record<string, unknown>, w);
    }
    return have === want;
  });
}
const latestFirst = (a: Snapshot, b: Snapshot) =>
  b.matchDate.getTime() - a.matchDate.getTime() || b.match.createdAt.getTime() - a.match.createdAt.getTime();

/**
 * An open Dispute by Kit: Lee and Kit won 11–7, they say, where Riley and Jo's 11–7 win is
 * recorded. The proposal lists the disputer's Team first.
 */
function aDispute(extra: Record<string, unknown> = {}) {
  const team = (points: number, ...players: (typeof PLAYERS)[keyof typeof PLAYERS][]) => ({
    points,
    players: players.map((p) => ({ playerId: p.id, name: p.displayName })),
  });
  return {
    id: "d-1",
    raisedAt: new Date("2026-12-30T14:00:00Z"),
    raisedBy: "Kit Moss",
    raisedByUserId: "u-kit",
    proposed: "Kit Moss & Lee Ortiz beat Jo Park & Riley Chen 11–7",
    note: "Game 1 was ours.",
    teams: [team(11, PLAYERS.lee, PLAYERS.kit), team(7, PLAYERS.riley, PLAYERS.jo)],
    ...extra,
  };
}

function aMatch(extra: Record<string, unknown> = {}) {
  const p = (team: number, player: (typeof PLAYERS)[keyof typeof PLAYERS]) => ({ team, playerId: player.id, player });
  return {
    id: "m-1",
    clubId: "c-1",
    tag: "Sunday Social",
    matchDate: new Date("2026-12-21T17:00:00Z"),
    createdAt: new Date("2026-12-30T15:42:00Z"),
    voidedAt: null,
    enteredByUserId: "u-jo",
    enteredBy: { displayName: "Jo Park" },
    participants: [p(1, PLAYERS.riley), p(1, PLAYERS.jo), p(2, PLAYERS.lee), p(2, PLAYERS.kit)],
    games: [{ id: "g-1", gameOrder: 1, team1Score: 11, team2Score: 7 }],
    disputes: [],
    ...extra,
  };
}

async function open(match: unknown = aMatch(), { as = "u-riley", from }: { as?: string; from?: string } = {}) {
  (getServerSession as jest.Mock).mockResolvedValue({ user: { id: as } });
  (prisma.match.findUnique as jest.Mock).mockResolvedValue(match);
  render(
    await MatchPage({
      params: Promise.resolve({ id: "m-1" }),
      searchParams: Promise.resolve(from ? { from } : {}),
    }),
  );
}

beforeEach(() => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  jest.clearAllMocks();
  (seesClub as jest.Mock).mockResolvedValue(true);
  (actsAsAdminOf as jest.Mock).mockResolvedValue(false);
  (getOpenDispute as jest.Mock).mockResolvedValue(null);
  snapshots = [...playedBefore((id) => RATINGS[id][0]), ...thisMatch()];
  (prisma.ratingSnapshot.findMany as jest.Mock).mockImplementation(async ({ where }: { where: Record<string, unknown> }) =>
    snapshots.filter((r) => meets(r, where)));
  (prisma.ratingSnapshot.findFirst as jest.Mock).mockImplementation(async ({ where }: { where: Record<string, unknown> }) =>
    snapshots.filter((r) => meets(r, where)).sort(latestFirst)[0] ?? null);
});

afterEach(() => jest.useRealTimers());

it("has the top bar titled Match, then the Event's name with the date under it, and Home lit", async () => {
  await open();
  expect(screen.getByRole("heading", { level: 1, name: "Match" })).toBeInTheDocument();
  const event = screen.getByRole("heading", { level: 2, name: "Sunday Social" });
  expect(classesOf(event)).toContain("text-headline");
  const date = event.nextElementSibling!;
  expect(date).toHaveTextContent(/^Dec 21$/);
  expect(classesOf(date)).toEqual(expect.arrayContaining(["text-caption", "text-meta"]));
  expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
  expect(screen.getByRole("link", { name: "Stats" })).not.toHaveAttribute("aria-current");
  // The old Club header is gone.
  expect(screen.queryByRole("button", { name: /Club/ })).toBeNull();
});

/** The scoreboard's rows, a Team each, top to bottom. */
const teamRows = () => within(screen.getByRole("region", { name: "Scoreboard" })).getAllByRole("listitem");

it("puts the winners first on the scoreboard, brighter, with each Nickname's Rating change and the Team's points", async () => {
  // Lee and Kit won this one, 11–6.
  await open(aMatch({ games: [{ id: "g-1", gameOrder: 1, team1Score: 6, team2Score: 11 }] }));
  const [first, second] = teamRows();

  expect(within(first).getByRole("img", { name: "Win" })).toHaveTextContent("W");
  expect(classesOf(within(first).getByRole("img"))).toContain("size-8.5");
  const lee = within(first).getByText("Lee Ortiz");
  expect(classesOf(lee)).toEqual(expect.arrayContaining(["font-semibold", "text-ink"]));
  const leeChange = within(first).getByText("−10");
  expect(classesOf(leeChange)).toEqual(expect.arrayContaining(["text-caption", "font-medium", "text-loss"]));
  expect(within(first).getByText("−9")).toBeInTheDocument();
  const points = within(first).getByText("11");
  expect(classesOf(points)).toEqual(expect.arrayContaining(["text-[28px]", "font-bold", "text-ink"]));

  expect(within(second).getByRole("img", { name: "Loss" })).toHaveTextContent("L");
  const riley = within(second).getByText("Riley Chen");
  expect(classesOf(riley)).toContain("text-sub");
  expect(classesOf(riley)).not.toContain("font-semibold");
  expect(classesOf(within(second).getByText("+12"))).toContain("text-win");
  expect(within(second).getByText("+11")).toBeInTheDocument();
  expect(classesOf(within(second).getByText("6"))).toEqual(expect.arrayContaining(["text-[28px]", "font-bold", "text-meta"]));

  // One Game: no Game count, no Game columns, and the old Team cards and Scores card are gone.
  expect(screen.getByText(/^Dec 21$/)).toBeInTheDocument();
  expect(screen.queryByText("Game")).toBeNull();
  expect(screen.queryByText("Scores")).toBeNull();
  expect(screen.queryByText("Team 1")).toBeNull();
});

it("leaves out a Rating change the Ratings don't have yet, as on a Player's first Match", async () => {
  snapshots = thisMatch();
  await open();
  expect(screen.queryByText(/^[+−]\d+$/)).toBeNull();
  expect(screen.getByText("Riley Chen")).toBeInTheDocument();
});

it("gives a Match of three Games a column for each Game, each Game's winning points brighter, and \"3 Games\" by the date", async () => {
  await open(aMatch({
    games: [
      { id: "g-1", gameOrder: 1, team1Score: 11, team2Score: 7 },
      { id: "g-2", gameOrder: 2, team1Score: 9, team2Score: 11 },
      { id: "g-3", gameOrder: 3, team1Score: 11, team2Score: 5 },
    ],
  }));
  expect(screen.getByText("Dec 21 · 3 Games")).toBeInTheDocument();

  const board = screen.getByRole("region", { name: "Scoreboard" });
  const heads = within(board).getByText("Game").parentElement!;
  expect(heads).toHaveTextContent(/^Game123$/);
  expect(classesOf(within(board).getByText("Game"))).toContain("text-label");

  const [winners, others] = teamRows();
  expect(within(winners).getByText("Riley Chen")).toBeInTheDocument();
  const cells = (row: HTMLElement) => within(row).getAllByText(/^\d+$/);
  expect(cells(winners).map((c) => c.textContent)).toEqual(["11", "9", "11"]);
  expect(cells(others).map((c) => c.textContent)).toEqual(["7", "11", "5"]);
  // Game 2 went to Lee and Kit: their 11 is the bright one there.
  expect(classesOf(cells(winners)[1])).toEqual(expect.arrayContaining(["text-[22px]", "font-medium", "text-meta"]));
  expect(classesOf(cells(others)[1])).toEqual(expect.arrayContaining(["text-[22px]", "font-bold", "text-ink"]));
  expect(classesOf(cells(winners)[0])).toEqual(expect.arrayContaining(["font-bold", "text-ink"]));
  expect(board.querySelector(".text-\\[28px\\]")).toBeNull();
});

it("shows the date as the headline for a Match with no Event, with the Game count under it", async () => {
  await open(aMatch({
    tag: null,
    games: [
      { id: "g-1", gameOrder: 1, team1Score: 11, team2Score: 7 },
      { id: "g-2", gameOrder: 2, team1Score: 11, team2Score: 9 },
    ],
  }));
  const headline = screen.getByRole("heading", { level: 2, name: "Dec 21" });
  expect(classesOf(headline)).toContain("text-headline");
  expect(headline.nextElementSibling).toHaveTextContent(/^2 Games$/);
});

it("shows a Match of one Game with no Event as its date alone", async () => {
  await open(aMatch({ tag: null }));
  const headline = screen.getByRole("heading", { level: 2, name: "Dec 21" });
  expect(headline.nextElementSibling).toBeNull();
});

it("says who recorded it and when, in Caption", async () => {
  await open();
  const line = screen.getByText("Recorded by Jo Park today at 10:42 AM.");
  expect(classesOf(line)).toEqual(expect.arrayContaining(["text-caption", "text-meta"]));
  expect(screen.queryByText(/Entered by/)).toBeNull();
});

it("says \"you\" to the Player who recorded it", async () => {
  await open(aMatch(), { as: "u-jo" });
  expect(screen.getByText("Recorded by you today at 10:42 AM.")).toBeInTheDocument();
});

it("ends with See the Matchup, which opens Stats › Matchup with the other three Players picked", async () => {
  await open(aMatch(), { as: "u-kit" });
  const row = screen.getByRole("link", { name: /See the Matchup/ });
  // Kit plays with Lee, against Riley and Jo.
  expect(row).toHaveAttribute("href", "/stats?player2=p-lee&player3=p-riley&player4=p-jo");
  const teams = within(row).getByText("Riley Chen & Jo Park vs Lee Ortiz & Kit Moss");
  expect(classesOf(teams)).toEqual(expect.arrayContaining(["text-caption", "text-meta", "truncate"]));
  expect(row.querySelector("svg")).not.toBeNull();
});

it("has no See the Matchup for a Club member who didn't play in it", async () => {
  await open(aMatch(), { as: "u-sam" });
  expect(screen.getByText("Riley Chen")).toBeInTheDocument();
  expect(screen.queryByText("See the Matchup")).toBeNull();
});

it("finds each Rating change from the Player's Match just before, played the same day and replayed by an older run", async () => {
  await open();
  for (const change of ["+12", "+11", "−10", "−9"]) expect(screen.getByText(change)).toBeInTheDocument();
});

it("takes the Rating change from the Player's own Match before this one, not a later one", async () => {
  // Riley also played a Match after this one, at 1030: it doesn't count here.
  snapshots.push(...playedBefore((id) => (id === "p-riley" ? 1030 : null), "m-2", "run-new").map((r) => ({
    ...r, matchDate: new Date("2026-12-22T17:00:00Z"), match: { createdAt: new Date("2026-12-22T15:00:00Z") },
  })));
  await open();
  expect(screen.getByText("+12")).toBeInTheDocument();
});

describe("who can open it, as before", () => {
  it("sends someone signed out to Start", async () => {
    await expect(open(aMatch(), { as: "" })).rejects.toThrow("redirect:/start");
  });

  it("is not found for someone outside its Club who isn't in it", async () => {
    (seesClub as jest.Mock).mockResolvedValue(false);
    await open(aMatch(), { as: "u-sam" });
    // An empty screen, in the page's own top bar and tab bar.
    expect(screen.getByRole("heading", { level: 2, name: "Match not found" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Match" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Back" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
    expect(screen.queryByRole("region", { name: "Scoreboard" })).toBeNull();
  });

  it("opens for its Players and its Recorder even outside its Club", async () => {
    (seesClub as jest.Mock).mockResolvedValue(false);
    await open(aMatch(), { as: "u-kit" });
    expect(screen.getByRole("region", { name: "Scoreboard" })).toBeInTheDocument();
  });

  it("says a Void Match is no longer there", async () => {
    await open(aMatch({ voidedAt: new Date("2026-12-29T12:00:00Z") }));
    expect(screen.getByRole("heading", { level: 2, name: "This Match is no longer available" })).toBeInTheDocument();
    expect(screen.getByText("It was Voided, so it no longer counts.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Match" })).toBeInTheDocument();
  });

  it("shows an open Dispute to the Match's Players", async () => {
    (getOpenDispute as jest.Mock).mockResolvedValue(aDispute());
    await open();
    expect(screen.getByRole("region", { name: "Disputed" })).toBeInTheDocument();
  });

  it("keeps an open Dispute from a Club member who isn't in it and isn't an Admin", async () => {
    await open(aMatch(), { as: "u-sam" });
    expect(getOpenDispute).not.toHaveBeenCalled();
  });
});

describe("Back and the tab bar", () => {
  it("goes back to where the page was opened in the app", async () => {
    jest.spyOn(window.history, "length", "get").mockReturnValue(3);
    await open(aMatch(), { from: "home" });
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(back).toHaveBeenCalledTimes(1);
    expect(push).not.toHaveBeenCalled();
  });

  it("goes to Home for a page opened from outside the app, so Back never leaves Vector", async () => {
    jest.spyOn(window.history, "length", "get").mockReturnValue(3);
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(push).toHaveBeenCalledWith("/command");
    expect(back).not.toHaveBeenCalled();
  });

  it("goes to the lit tab's first screen when there's nowhere to go back to", async () => {
    jest.spyOn(window.history, "length", "get").mockReturnValue(1);
    await open(aMatch(), { from: "stats" });
    expect(screen.getByRole("link", { name: "Stats" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Home" })).not.toHaveAttribute("aria-current");
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(push).toHaveBeenCalledWith("/stats");
    expect(back).not.toHaveBeenCalled();
  });

  it("lights Home for a page opened from anywhere else, such as a link", async () => {
    jest.spyOn(window.history, "length", "get").mockReturnValue(1);
    await open(aMatch(), { from: "somewhere" });
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(push).toHaveBeenCalledWith("/command");
  });
});

/** The page's content, top to bottom, under the top bar. */
const lastOnPage = () => screen.getByRole("main").firstElementChild!.lastElementChild!;

describe("the one thing to do, at the bottom (#136)", () => {
  // Today is Dec 30. A Match can be disputed until the end of the 7th day after its date.
  const DEC_24 = new Date("2026-12-24T17:00:00Z");

  it("offers a Player whose Match someone else recorded to dispute it, until its last day", async () => {
    await open(aMatch({ matchDate: DEC_24 }), { as: "u-riley" });
    const line = screen.getByText("Wrong score? You can dispute it until Dec 31.");
    expect(classesOf(line)).toEqual(expect.arrayContaining(["text-caption", "text-meta", "text-center"]));
    const dispute = screen.getByRole("link", { name: "Dispute the score" });
    expect(dispute).toHaveAttribute("href", "/enter/dispute/m-1");
    expect(classesOf(dispute)).toEqual(expect.arrayContaining(["bg-raised", "w-full"]));
    // It ends the page, below See the Matchup.
    expect(lastOnPage()).toContainElement(dispute);
    expect(screen.queryByRole("link", { name: "Edit the score" })).toBeNull();
  });

  it("still offers it on its last day", async () => {
    await open(aMatch({ matchDate: new Date("2026-12-23T22:00:00Z") }), { as: "u-riley" });
    expect(screen.getByText("Wrong score? You can dispute it until Dec 30.")).toBeInTheDocument();
  });

  it("offers nothing after its last day, so the page ends at See the Matchup", async () => {
    await open(aMatch(), { as: "u-riley" });
    expect(screen.queryByRole("link", { name: "Dispute the score" })).toBeNull();
    expect(screen.queryByText(/Wrong score/)).toBeNull();
    expect(lastOnPage()).toContainElement(screen.getByRole("link", { name: /See the Matchup/ }));
  });

  it("offers nothing once it's been disputed, or a Dispute on it expired", async () => {
    await open(aMatch({ matchDate: DEC_24, disputes: [{ status: "open" }] }), { as: "u-riley" });
    expect(screen.queryByRole("link", { name: "Dispute the score" })).toBeNull();
    cleanup();
    await open(aMatch({ matchDate: DEC_24, disputes: [{ status: "expired" }] }), { as: "u-riley" });
    expect(screen.queryByRole("link", { name: "Dispute the score" })).toBeNull();
  });

  it("offers nothing to a Player who was removed, as the Dispute screen refuses them", async () => {
    const removed = { ...PLAYERS.riley, deletedAt: new Date("2026-12-29T12:00:00Z") };
    const match = aMatch({ matchDate: DEC_24 });
    match.participants[0] = { team: 1, playerId: removed.id, player: removed };
    await open(match, { as: "u-riley" });
    expect(screen.queryByRole("link", { name: "Dispute the score" })).toBeNull();
  });

  it("offers nothing to a Club member who didn't play in it", async () => {
    await open(aMatch({ matchDate: DEC_24 }), { as: "u-sam" });
    expect(screen.queryByRole("link", { name: "Dispute the score" })).toBeNull();
  });

  it("offers the Recorder to edit it on the day they recorded it, and not to dispute it", async () => {
    // Recorded today at 10:42 AM.
    await open(aMatch({ matchDate: DEC_24 }), { as: "u-jo" });
    expect(screen.getByText("You can edit it until midnight. After that, ask an Admin.")).toBeInTheDocument();
    const editLink = screen.getByRole("link", { name: "Edit the score" });
    expect(editLink).toHaveAttribute("href", "/enter/edit/m-1");
    expect(classesOf(editLink)).toEqual(expect.arrayContaining(["bg-raised", "w-full"]));
    expect(lastOnPage()).toContainElement(editLink);
    expect(screen.queryByRole("link", { name: "Dispute the score" })).toBeNull();
  });

  it("offers the Recorder nothing after midnight", async () => {
    await open(aMatch({ matchDate: DEC_24, createdAt: new Date("2026-12-29T23:00:00Z") }), { as: "u-jo" });
    expect(screen.queryByRole("link", { name: "Edit the score" })).toBeNull();
    expect(screen.queryByText(/edit it until midnight/)).toBeNull();
  });
});

describe("an open Dispute, under the Event's name (#136)", () => {
  const disputed = (extra: Record<string, unknown> = {}) => aMatch({ disputes: [{ status: "open" }], ...extra });
  const notice = () => screen.getByRole("region", { name: "Disputed" });

  beforeEach(() => (getOpenDispute as jest.Mock).mockResolvedValue(aDispute()));

  it("says who disputes the score and the score they say is right, in the scoreboard's order, with their note", async () => {
    await open(disputed(), { as: "u-riley" });
    expect(within(notice()).getByRole("img", { name: "Warning" })).toBeInTheDocument();
    expect(notice()).toHaveTextContent("Kit Moss disputes the score");
    // Riley and Jo are first on the scoreboard, at 11 and 7.
    expect(notice()).toHaveTextContent("They say Riley Chen & Jo Park 7–11 Lee Ortiz & Kit Moss, not 11–7.");
    expect(notice()).toHaveTextContent("“Game 1 was ours.”");
    expect(notice()).toHaveTextContent("Jo Park can accept it by midnight, or an Admin settles it. Until then the Match counts as recorded.");
    // It sits under the Event's name, above the scoreboard, and only the Recorder can accept.
    expect(screen.getByRole("heading", { level: 2, name: "Sunday Social" }).parentElement!.nextElementSibling).toBe(notice());
    expect(screen.queryByRole("button", { name: /Accept/ })).toBeNull();
  });

  it("says You to the Player who disputes it", async () => {
    await open(disputed(), { as: "u-kit" });
    expect(notice()).toHaveTextContent("You dispute the score");
    expect(notice()).toHaveTextContent("You say Riley Chen & Jo Park 7–11 Lee Ortiz & Kit Moss, not 11–7.");
  });

  it("names the Players a Dispute changes, with no recorded score to compare", async () => {
    (getOpenDispute as jest.Mock).mockResolvedValue(aDispute({
      teams: [
        { points: 11, players: [{ playerId: "p-riley", name: "Riley Chen" }, { playerId: null, name: "Sam Lee (new)" }] },
        { points: 9, players: [{ playerId: "p-lee", name: "Lee Ortiz" }, { playerId: "p-kit", name: "Kit Moss" }] },
      ],
    }));
    await open(disputed(), { as: "u-riley" });
    expect(notice()).toHaveTextContent("They say Riley Chen & Sam Lee (new) 11–9 Lee Ortiz & Kit Moss.");
  });

  it("compares every Game's score when more than one was recorded", async () => {
    await open(disputed({
      games: [
        { id: "g-1", gameOrder: 1, team1Score: 11, team2Score: 7 },
        { id: "g-2", gameOrder: 2, team1Score: 9, team2Score: 11 },
        { id: "g-3", gameOrder: 3, team1Score: 11, team2Score: 5 },
      ],
    }), { as: "u-riley" });
    expect(notice()).toHaveTextContent("7–11 Lee Ortiz & Kit Moss, not 11–7, 9–11, 11–5.");
  });

  it("says only an Admin can settle it once its Recorder's day is over", async () => {
    await open(disputed({ createdAt: new Date("2026-12-29T23:00:00Z") }), { as: "u-jo" });
    expect(notice()).toHaveTextContent("An Admin settles it. Until then the Match counts as recorded.");
    expect(screen.queryByRole("button", { name: /Accept/ })).toBeNull();
  });

  describe("for its Recorder, on the day they recorded it", () => {
    const reply = (status: number, body: unknown) =>
      jest.fn(async () => ({ ok: status < 300, status, json: async () => body }));

    it("ends with Accept and that score, a Small button", async () => {
      await open(disputed(), { as: "u-jo" });
      expect(notice()).toHaveTextContent("Accept by midnight, or an Admin settles it. Until then the Match counts as recorded.");
      const accept = within(notice()).getByRole("button", { name: "Accept 7–11" });
      expect(classesOf(accept)).toEqual(expect.arrayContaining(["bg-action", "min-h-9"]));
    });

    it("accepts it as the Disputes card does, then opens the corrected Match", async () => {
      global.fetch = reply(200, { ok: true, outcome: "accepted", correctionId: "m-2" }) as unknown as typeof fetch;
      await open(disputed(), { as: "u-jo", from: "home" });
      fireEvent.click(screen.getByRole("button", { name: "Accept 7–11" }));
      await screen.findByRole("button", { name: "Accepting…" });
      await waitFor(() => expect(replace).toHaveBeenCalledWith("/match/m-2?from=home"));
      expect(global.fetch).toHaveBeenCalledWith("/api/disputes/d-1/accept", expect.objectContaining({
        method: "POST", body: JSON.stringify({ action: "accept", keep: false }),
      }));
    });

    it("keeps a page opened from outside the app that way", async () => {
      global.fetch = reply(200, { ok: true, outcome: "accepted", correctionId: "m-2" }) as unknown as typeof fetch;
      await open(disputed(), { as: "u-jo" });
      fireEvent.click(screen.getByRole("button", { name: "Accept 7–11" }));
      await waitFor(() => expect(replace).toHaveBeenCalledWith("/match/m-2"));
    });

    it("stays on the Match when it already had that result", async () => {
      global.fetch = reply(200, { ok: true, outcome: "accepted", correctionId: null }) as unknown as typeof fetch;
      await open(disputed(), { as: "u-jo" });
      fireEvent.click(screen.getByRole("button", { name: "Accept 7–11" }));
      await waitFor(() => expect(refresh).toHaveBeenCalled());
      expect(replace).not.toHaveBeenCalled();
    });

    it("asks first when the score it gives seems recorded already, then accepts it anyway", async () => {
      global.fetch = reply(409, { error: "duplicate_match", message: "Recorded already." }) as unknown as typeof fetch;
      await open(disputed(), { as: "u-jo" });
      fireEvent.click(screen.getByRole("button", { name: "Accept 7–11" }));
      expect(await screen.findByText("Recorded already?")).toBeInTheDocument();
      global.fetch = reply(200, { ok: true, outcome: "accepted", correctionId: "m-2" }) as unknown as typeof fetch;
      fireEvent.click(screen.getByRole("button", { name: "Accept anyway" }));
      await waitFor(() => expect(replace).toHaveBeenCalledWith("/match/m-2"));
      expect(global.fetch).toHaveBeenCalledWith("/api/disputes/d-1/accept", expect.objectContaining({
        body: JSON.stringify({ action: "accept", keep: true }),
      }));
    });

    it("says why when it couldn't accept it", async () => {
      global.fetch = reply(403, { error: "window_closed", message: "An Admin will settle it." }) as unknown as typeof fetch;
      await open(disputed(), { as: "u-jo" });
      fireEvent.click(screen.getByRole("button", { name: "Accept 7–11" }));
      expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't accept the Dispute");
      expect(screen.getByRole("alert")).toHaveTextContent("An Admin will settle it.");
      expect(replace).not.toHaveBeenCalled();
    });
  });
});
