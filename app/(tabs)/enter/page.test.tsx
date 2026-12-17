/**
 * Enter Match — recent-player chips fill slots in reading order; the event
 * tag carries over for the rest of the day.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen, fireEvent, within, waitFor, act } from "@testing-library/react";
import EnterPage from "./page";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

let mockRole = "user";
jest.mock("next-auth/react", () => ({
  useSession: () => ({
    data: { user: { name: "Me", role: mockRole } },
    status: "authenticated",
  }),
}));

const players = (...names: string[]) =>
  names.map((name, i) => ({ id: `id-${name}`, displayName: name, rating: 1000 + i, claimed: true, matchCount: 20 }));

const recent = players("Alice", "Bob", "Carol", "Dave");

/** GET /api/players/recent reply. Tests may replace it. */
let recentReply: { players: ReturnType<typeof players>; adminPlayers?: ReturnType<typeof players> };

function response(body: unknown) {
  return { ok: true, status: 200, json: () => Promise.resolve(body) } as unknown as Response;
}

function jsonResponse(body: unknown) {
  return Promise.resolve(response(body));
}

/** A fetch that never answers — proves the screen doesn't wait for it. */
const pending = () => new Promise<Response>(() => {});

/** Reply to the n-th GET /api/tags call (0 = on page load). Tests may replace it. */
let tagsReply: (call: number) => Promise<Response>;

beforeAll(() => {
  // jsdom has no layout; the page scrolls the submit button into view.
  Element.prototype.scrollIntoView = jest.fn();
});

beforeEach(() => {
  mockRole = "user";
  recentReply = { players: recent, adminPlayers: recent };
  tagsReply = () => jsonResponse({ tags: [], todayTag: null });
  let tagsCalls = 0;
  global.fetch = jest.fn((url: string) => {
    if (url.startsWith("/api/players/recent")) return jsonResponse(recentReply);
    if (url.startsWith("/api/tags")) return tagsReply(tagsCalls++);
    if (url.startsWith("/api/matches")) return jsonResponse({ ok: true, matches: [{ id: "m1" }] });
    return jsonResponse({ players: [] }); // name search: no existing players
  }) as jest.Mock;
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** The team card whose header reads `label` ("Your Partner", "Opponents", "Team 1", "Team 2"). */
function card(label: string): HTMLElement {
  return screen.getByText(label).closest(".rounded-2xl") as HTMLElement;
}

const chip = (name: string) => screen.findByRole("button", { name });
const emptyInputs = () => screen.getAllByPlaceholderText(/search or type a name/i);
const tagInput = () => screen.getByPlaceholderText(/winter league/i);

/** The standard default tag for the mocked session user "Me". */
function standardTag() {
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${mm}/${dd} · Me`;
}

/** Fill a normal-mode match with chips and a score, submit it, and start the next one. */
async function submitAndStartNext() {
  for (const name of ["Alice", "Bob", "Carol"]) fireEvent.click(await chip(name));
  fireEvent.click(screen.getAllByRole("button", { name: "WIN?" })[0]!); // Team 1 wins 11–…
  fireEvent.change(screen.getAllByRole("spinbutton")[1]!, { target: { value: "5" } });
  fireEvent.click(screen.getByRole("button", { name: "Submit Match" }));
  fireEvent.click(await screen.findByRole("button", { name: "Enter another match" }));
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("Enter Match — saving", () => {
  it("confirms the Match as soon as it's saved, with Ratings still to come", async () => {
    // The create response no longer carries anything about Ratings: they are
    // recalculated after it (#29).
    render(<EnterPage />);
    for (const name of ["Alice", "Bob", "Carol"]) fireEvent.click(await chip(name));
    fireEvent.click(screen.getAllByRole("button", { name: "WIN?" })[0]!);
    fireEvent.change(screen.getAllByRole("spinbutton")[1]!, { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Submit Match" }));

    expect(await screen.findByText("Match Recorded")).toBeInTheDocument();
    expect(screen.getByText("Match saved. Ratings will update in a moment.")).toBeInTheDocument();
    expect(screen.queryByText(/have been updated/)).not.toBeInTheDocument();
  });

  /** The body of the one POST /api/matches request. */
  function sentBatch() {
    const calls = (global.fetch as jest.Mock).mock.calls.filter(
      ([url, init]: [string, RequestInit?]) => url === "/api/matches" && init?.method === "POST",
    );
    expect(calls).toHaveLength(1);
    return JSON.parse(calls[0][1].body as string);
  }

  it("sends a batch of one: the Recorder as 'me', Players by id, one Game's score, the Event, and no date", async () => {
    render(<EnterPage />);
    for (const name of ["Alice", "Bob", "Carol"]) fireEvent.click(await chip(name));
    fireEvent.click(screen.getAllByRole("button", { name: "WIN?" })[0]!);
    fireEvent.change(screen.getAllByRole("spinbutton")[1]!, { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Submit Match" }));
    await screen.findByText("Match Recorded");

    expect(sentBatch()).toEqual({
      event: standardTag(),
      matches: [
        {
          team1: [{ me: true }, { playerId: "id-Alice" }],
          team2: [{ playerId: "id-Bob" }, { playerId: "id-Carol" }],
          score: { team1: 11, team2: 5 },
          keep: false,
        },
      ],
    });
  });

  it("sends a typed new name as confirmed", async () => {
    render(<EnterPage />);
    fireEvent.click(await chip("Alice"));
    fireEvent.click(await chip("Bob"));
    const opponent2 = emptyInputs()[0]!;
    fireEvent.change(opponent2, { target: { value: "Zed" } });
    fireEvent.click(screen.getAllByRole("button", { name: "WIN?" })[0]!);
    fireEvent.change(screen.getAllByRole("spinbutton")[1]!, { target: { value: "5" } });
    fireEvent.click(await screen.findByRole("button", { name: "Submit Match" }));
    await screen.findByText("Match Recorded");

    expect(sentBatch().matches[0].team2).toEqual([{ playerId: "id-Bob" }, { name: "Zed", confirmed: true }]);
  });

  it("sends all four Players by id when an Admin enters on behalf of players", async () => {
    mockRole = "admin";
    render(<EnterPage />);
    fireEvent.click(screen.getAllByRole("switch")[0]!); // "Enter on behalf of players"
    for (const name of ["Alice", "Bob", "Carol", "Dave"]) fireEvent.click(await chip(name));
    fireEvent.click(screen.getAllByRole("button", { name: "WIN?" })[0]!);
    fireEvent.change(screen.getAllByRole("spinbutton")[1]!, { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Submit Match" }));
    await screen.findByText("Match Recorded");

    const sent = sentBatch();
    expect(sent.matches[0].team1).toEqual([{ playerId: "id-Alice" }, { playerId: "id-Bob" }]);
    expect(sent.matches[0].team2).toEqual([{ playerId: "id-Carol" }, { playerId: "id-Dave" }]);
    expect(sent).not.toHaveProperty("adminMode");
  });

  it("shows the server's message when the Match is refused", async () => {
    (global.fetch as jest.Mock).mockImplementation((url: string) => {
      if (url.startsWith("/api/players/recent")) return jsonResponse(recentReply);
      if (url.startsWith("/api/tags")) return jsonResponse({ tags: [], todayTag: null });
      if (url.startsWith("/api/matches")) {
        return Promise.resolve({
          ok: false,
          status: 422,
          json: () =>
            Promise.resolve({
              error: "invalid_matches",
              message: "A Match can't end in a tie",
              problems: [{ index: 0, problem: "tied_score" }],
            }),
        } as unknown as Response);
      }
      return jsonResponse({ players: [] });
    });
    render(<EnterPage />);
    for (const name of ["Alice", "Bob", "Carol"]) fireEvent.click(await chip(name));
    fireEvent.click(screen.getAllByRole("button", { name: "WIN?" })[0]!);
    fireEvent.change(screen.getAllByRole("spinbutton")[1]!, { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Submit Match" }));

    expect(await screen.findByText("A Match can't end in a tie")).toBeInTheDocument();
  });

  it("records one Game: there's no '+ add game'", async () => {
    render(<EnterPage />);

    expect(await chip("Alice")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /add game/i })).not.toBeInTheDocument();
  });
});

describe("Enter Match — duplicate warning", () => {
  function replyDuplicate(existing: object) {
    (global.fetch as jest.Mock).mockImplementation((url: string) => {
      if (url.startsWith("/api/players/recent")) return jsonResponse(recentReply);
      if (url.startsWith("/api/tags")) return jsonResponse({ tags: [], todayTag: null });
      if (url.startsWith("/api/matches")) {
        return Promise.resolve({
          ok: false,
          status: 409,
          json: () =>
            Promise.resolve({ error: "duplicate_match", message: "Looks recorded", duplicates: [{ index: 0, existing }] }),
        } as unknown as Response);
      }
      return jsonResponse({ players: [] });
    });
  }

  async function fillAndSubmit() {
    render(<EnterPage />);
    for (const name of ["Alice", "Bob", "Carol"]) fireEvent.click(await chip(name));
    fireEvent.click(screen.getAllByRole("button", { name: "WIN?" })[0]!);
    fireEvent.change(screen.getAllByRole("spinbutton")[1]!, { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Submit Match" }));
  }

  it("names who recorded the earlier Match, when, and under which Event", async () => {
    replyDuplicate({
      id: "m0",
      matchDate: new Date().toISOString(),
      event: "Tuesday Ladder",
      recordedBy: "Emery",
      recordedByYou: false,
    });
    await fillAndSubmit();

    expect(
      await screen.findByText(/^Emery already recorded this Match today at .+, under Tuesday Ladder\.$/),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View existing match" })).toHaveAttribute("href", "/match/m0");
    expect(screen.getByRole("button", { name: "Save anyway" })).toBeInTheDocument();
  });

  it("warns about the Recorder's own earlier Match", async () => {
    replyDuplicate({
      id: "m0",
      matchDate: new Date().toISOString(),
      event: null,
      recordedBy: "Me",
      recordedByYou: true,
    });
    await fillAndSubmit();

    expect(await screen.findByText(/^You already recorded this Match today at /)).toBeInTheDocument();
  });

  it("'Save anyway' sends the Match again marked Keep", async () => {
    replyDuplicate({ id: "m0", matchDate: new Date().toISOString(), event: null, recordedBy: "Me", recordedByYou: true });
    await fillAndSubmit();
    fireEvent.click(await screen.findByRole("button", { name: "Save anyway" }));

    await waitFor(() => {
      const posts = (global.fetch as jest.Mock).mock.calls.filter(
        ([url, init]: [string, RequestInit?]) => url === "/api/matches" && init?.method === "POST",
      );
      expect(posts).toHaveLength(2);
      expect(JSON.parse(posts[1][1].body as string).matches[0].keep).toBe(true);
    });
  });
});

describe("Enter Match — chip order", () => {
  it("fills Partner, then Opponent 1, then Opponent 2", async () => {
    render(<EnterPage />);
    fireEvent.click(await chip("Alice"));
    fireEvent.click(await chip("Bob"));
    fireEvent.click(await chip("Carol"));

    expect(within(card("Your Partner")).getByText("Alice")).toBeInTheDocument();
    const opponents = within(card("Opponents"));
    expect(opponents.getByText("Bob")).toBeInTheDocument();
    expect(opponents.getByText("Carol")).toBeInTheDocument();
  });

  it("still fills Partner first after an opponent field was focused and left", async () => {
    // The reported bug: the screen remembered the last focused field and sent
    // the next chip there, putting the user's partner on Team 2.
    render(<EnterPage />);
    const opponent1Input = emptyInputs()[1]!;
    fireEvent.focus(opponent1Input);
    fireEvent.blur(opponent1Input);

    fireEvent.click(await chip("Alice"));

    expect(within(card("Your Partner")).getByText("Alice")).toBeInTheDocument();
    expect(within(card("Opponents")).queryByText("Alice")).not.toBeInTheDocument();
  });

  it("still fills Partner first after 'Enter another match'", async () => {
    // The every-time repro: type an opponent's name, submit, start again.
    render(<EnterPage />);
    const opponent2Input = emptyInputs()[2]!;
    fireEvent.focus(opponent2Input);
    fireEvent.change(opponent2Input, { target: { value: "Zed" } });
    fireEvent.click(await chip("Alice"));
    fireEvent.click(await chip("Bob"));

    fireEvent.click(screen.getAllByRole("button", { name: "WIN?" })[0]!); // Team 1 wins 11–…
    fireEvent.change(screen.getAllByRole("spinbutton")[1]!, { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Submit Match" }));
    fireEvent.click(await screen.findByRole("button", { name: "Enter another match" }));

    fireEvent.click(await chip("Carol"));

    expect(within(card("Your Partner")).getByText("Carol")).toBeInTheDocument();
    expect(within(card("Opponents")).queryByText("Carol")).not.toBeInTheDocument();
  });

  it("fills Team 1 before Team 2 when entering on behalf of players", async () => {
    mockRole = "admin";
    render(<EnterPage />);
    fireEvent.click(screen.getAllByRole("switch")[0]!); // "Enter on behalf of players"

    for (const name of ["Alice", "Bob", "Carol", "Dave"]) fireEvent.click(await chip(name));

    const team1 = within(card("Team 1"));
    const team2 = within(card("Team 2"));
    expect(team1.getByText("Alice")).toBeInTheDocument();
    expect(team1.getByText("Bob")).toBeInTheDocument();
    expect(team2.getByText("Carol")).toBeInTheDocument();
    expect(team2.getByText("Dave")).toBeInTheDocument();
  });
});

describe("Enter Match — chip strip contents", () => {
  /** Chip labels in on-screen order. */
  async function chipLabels(expected: string[]) {
    await chip(expected[0]!);
    return screen
      .getAllByRole("button")
      .map((b) => b.textContent)
      .filter((t): t is string => !!t && expected.includes(t));
  }

  it("shows chips in exactly the order the server sends them", async () => {
    recentReply = { players: players("Travis", "Almir", "Joel", "Paul", "Stone") };
    render(<EnterPage />);

    expect(await chipLabels(["Travis", "Almir", "Joel", "Paul", "Stone"])).toEqual([
      "Travis",
      "Almir",
      "Joel",
      "Paul",
      "Stone",
    ]);
  });

  it("switches to the admin list when entering on behalf of players", async () => {
    mockRole = "admin";
    recentReply = { players: recent, adminPlayers: players("Eve", "Finn", "Gus", "Hal") };
    render(<EnterPage />);
    await chip("Alice");

    fireEvent.click(screen.getAllByRole("switch")[0]!); // "Enter on behalf of players"

    expect(await chipLabels(["Eve", "Finn", "Gus", "Hal"])).toEqual(["Eve", "Finn", "Gus", "Hal"]);
    expect(screen.queryByRole("button", { name: "Alice" })).not.toBeInTheDocument();
  });
});

describe("Enter Match — next-slot highlight", () => {
  it("marks the slot the next chip will fill, and moves as slots fill", async () => {
    render(<EnterPage />);
    await chip("Alice"); // highlight appears once chips have loaded

    const [partnerInput, opponent1Input, opponent2Input] = emptyInputs();
    expect(partnerInput).toHaveClass("border-dashed");
    expect(opponent1Input).not.toHaveClass("border-dashed");
    expect(opponent2Input).not.toHaveClass("border-dashed");

    fireEvent.click(await chip("Alice"));

    const [nextOpponent1, nextOpponent2] = emptyInputs();
    expect(nextOpponent1).toHaveClass("border-dashed");
    expect(nextOpponent2).not.toHaveClass("border-dashed");
  });

  it("shows no highlight once every slot is filled", async () => {
    render(<EnterPage />);
    for (const name of ["Alice", "Bob", "Carol"]) fireEvent.click(await chip(name));

    expect(screen.queryAllByPlaceholderText(/search or type a name/i)).toHaveLength(0);
    expect(document.querySelector(".border-dashed")).toBeNull();
  });
});

describe("Enter Match — event tag carries over", () => {
  it("shows the standard default when no match was entered today", async () => {
    render(<EnterPage />);
    await waitFor(() => expect(tagInput()).toHaveValue(standardTag()));
  });

  it("pre-fills today's tag from the server", async () => {
    tagsReply = () => jsonResponse({ tags: ["fall classic"], todayTag: "fall classic" });
    render(<EnterPage />);
    await waitFor(() => expect(tagInput()).toHaveValue("fall classic"));
  });

  it("replaces the standard default when today's tag arrives after it", async () => {
    let answer!: (r: Response) => void;
    tagsReply = () => new Promise<Response>((resolve) => { answer = resolve; });
    render(<EnterPage />);
    await waitFor(() => expect(tagInput()).toHaveValue(standardTag()));

    await act(async () => answer(response({ tags: [], todayTag: "fall classic" })));

    await waitFor(() => expect(tagInput()).toHaveValue("fall classic"));
  });

  it("carries a newly typed tag to the next match without waiting for the server", async () => {
    tagsReply = (call) => (call === 0 ? jsonResponse({ tags: [], todayTag: null }) : pending());
    render(<EnterPage />);
    await waitFor(() => expect(tagInput()).toHaveValue(standardTag()));
    fireEvent.change(tagInput(), { target: { value: "  Fall   Classic " } });

    await submitAndStartNext();

    await waitFor(() => expect(tagInput()).toHaveValue("Fall Classic"));
  });

  it("falls back to the standard default after a match submitted with no tag", async () => {
    tagsReply = (call) => (call === 0 ? jsonResponse({ tags: [], todayTag: "fall classic" }) : pending());
    render(<EnterPage />);
    await waitFor(() => expect(tagInput()).toHaveValue("fall classic"));
    fireEvent.click(screen.getByRole("button", { name: "Clear event" }));

    await submitAndStartNext();

    await waitFor(() => expect(tagInput()).toHaveValue(standardTag()));
  });

  it("starts empty in admin mode, even with a tag from today", async () => {
    mockRole = "admin";
    tagsReply = () => jsonResponse({ tags: [], todayTag: "fall classic" });
    render(<EnterPage />);
    await waitFor(() => expect(tagInput()).toHaveValue("fall classic"));

    fireEvent.click(screen.getAllByRole("switch")[0]!); // "Enter on behalf of players"

    await waitFor(() => expect(tagInput()).toHaveValue(""));
  });
});
