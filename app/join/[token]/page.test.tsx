/**
 * The join page (#59, #60): a newcomer types only their Nickname and is in as
 * a Guest; someone signed in joins with one tap, or, in a Club with Unclaimed
 * Players, is first asked "Played here before?" (#134); a replaced link says
 * to ask a member. All in the signed-out layout (#128). Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const push = jest.fn();
const redirect = jest.fn((to: string) => {
  throw new Error(`redirect:${to}`);
});
jest.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: jest.fn() }),
  redirect: (to: string) => redirect(to),
}));

let cookieNames: string[] = [];
jest.mock("next/headers", () => ({
  cookies: async () => ({ has: (name: string) => cookieNames.includes(name) }),
}));

const signIn = jest.fn();
jest.mock("next-auth/react", () => ({ signIn: (...args: unknown[]) => signIn(...args) }));

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/db", () => ({ prisma: {} }));
jest.mock("@/lib/services/join-link", () => ({
  ...jest.requireActual("@/lib/services/join-link"),
  clubForJoinToken: jest.fn(),
}));
jest.mock("@/lib/services/joining", () => ({
  ...jest.requireActual("@/lib/services/joining"),
  playedHereBefore: jest.fn(),
}));

import { getServerSession } from "next-auth";
import { clubForJoinToken } from "@/lib/services/join-link";
import { playedHereBefore } from "@/lib/services/joining";
import JoinPage from "./page";
import { expectInOrder, expectNoBack } from "@/lib/testing/page-order";

const fetchMock = jest.fn();

async function open(token = "live-token") {
  render(await JoinPage({ params: Promise.resolve({ token }) }));
}

const nickname = () => screen.getByRole("textbox", { name: "Nickname" });

beforeEach(() => {
  jest.clearAllMocks();
  cookieNames = [];
  localStorage.clear();
  global.fetch = fetchMock as unknown as typeof fetch;
  jest.mocked(clubForJoinToken).mockResolvedValue({ id: "founders-club", name: "Founders Club" });
  jest.mocked(getServerSession).mockResolvedValue(null);
  jest.mocked(playedHereBefore).mockResolvedValue(null);
  signIn.mockResolvedValue({ ok: true, error: null });
});

describe("signed out", () => {
  it("shows the wordmark, the title and its line, Nickname, Join <Club> and the way to sign in, in that order, with no Back", async () => {
    await open();
    expectInOrder([
      screen.getByText("Vector"),
      screen.getByRole("heading", { level: 1, name: "Join Founders Club" }),
      screen.getByText("Type your nickname and you're in."),
      nickname(),
      screen.getByRole("button", { name: "Join Founders Club" }),
      screen.getByText("Already have an Account?"),
      screen.getByRole("link", { name: "Sign in" }),
    ]);
    expectNoBack();
  });

  it("labels the field Nickname, with its help line", async () => {
    await open();
    expect(nickname()).toHaveAccessibleDescription("Other Players see it on Matches and Leaderboards.");
  });

  it("joins with only a Nickname, as a Guest, and goes Home", async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ status: "guest", clubName: "Founders Club" }) });
    await open();

    fireEvent.change(nickname(), { target: { value: "Sam Rivera" } });
    fireEvent.click(screen.getByRole("button", { name: "Join Founders Club" }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/join",
        expect.objectContaining({ method: "POST", body: JSON.stringify({ token: "live-token", name: "Sam Rivera" }) }),
      ),
    );
    await waitFor(() => expect(signIn).toHaveBeenCalledWith("guest", { redirect: false }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/command"));
  });

  it("offers members with an Account a way to sign in, coming back here after", async () => {
    await open();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in?next=%2Fjoin%2Flive-token");
  });

  it("says on the field why a Nickname was refused", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 400, json: async () => ({ error: "Enter a nickname, up to 50 characters." }) });
    await open();
    fireEvent.change(nickname(), { target: { value: "Sam" } });
    fireEvent.click(screen.getByRole("button", { name: "Join Founders Club" }));

    await waitFor(() => expect(nickname()).toHaveAccessibleDescription("Enter a nickname, up to 50 characters."));
    expect(nickname()).toHaveAttribute("aria-invalid", "true");
    expect(screen.queryByRole("alert", { name: /Couldn't join/ })).toBeNull();
    expect(signIn).not.toHaveBeenCalled();
  });

  it.each([
    ["the link was replaced", { status: 410, error: "This link no longer works. Ask a member for the current one." }, "This link no longer works. Ask a member for the current one."],
    ["too many tries", { status: 429, error: undefined }, "Too many tries. Wait a minute and try again."],
    ["something went wrong", { status: 500, error: undefined }, "Something went wrong. Please try again."],
  ])("says in a notice why joining failed when %s, leaving the field alone", async (_, { status, error }, words) => {
    fetchMock.mockResolvedValue({ ok: false, status, json: async () => (error ? { error } : {}) });
    await open();
    fireEvent.change(nickname(), { target: { value: "Sam" } });
    fireEvent.click(screen.getByRole("button", { name: "Join Founders Club" }));

    const notice = await screen.findByRole("alert");
    expect(notice).toHaveTextContent("Couldn't join Founders Club");
    expect(notice).toHaveTextContent(words);
    expect(nickname()).not.toHaveAttribute("aria-invalid", "true");
    expect(signIn).not.toHaveBeenCalled();
  });
});

describe('"Is this you?" (#61)', () => {
  const nameMatch = (found: { account: boolean; unclaimed: boolean; guest: boolean }) => ({
    ok: true,
    status: 200,
    json: async () => ({ status: "name_match", clubName: "Founders Club", name: "Ed Park", found }),
  });
  const guestMade = { ok: true, status: 200, json: async () => ({ status: "guest", clubName: "Founders Club" }) };

  async function joinAs(name: string) {
    await open();
    fireEvent.change(nickname(), { target: { value: name } });
    fireEvent.click(screen.getByRole("button", { name: "Join Founders Club" }));
  }

  it("shows Back, the title and its line, Sign in with your email, the Invite line and I'm a different <Nickname>, in that order", async () => {
    fetchMock.mockResolvedValueOnce(nameMatch({ account: true, unclaimed: true, guest: false }));
    await joinAs("Ed Park");

    expectInOrder([
      await screen.findByRole("button", { name: "Back" }),
      screen.getByRole("heading", { level: 1, name: "Is this you?" }),
      screen.getByText("Someone in Founders Club is already called Ed Park."),
      screen.getByRole("link", { name: "Sign in with your email" }),
      screen.getByText("If that's you, ask a member or an Admin for your Invite."),
      screen.getByRole("button", { name: "I'm a different Ed Park" }),
    ]);
  });

  it("goes Back to Join with the Nickname still typed", async () => {
    fetchMock.mockResolvedValueOnce(nameMatch({ account: true, unclaimed: false, guest: false }));
    await joinAs("Ed Park");

    fireEvent.click(await screen.findByRole("button", { name: "Back" }));

    expect(screen.getByRole("heading", { level: 1, name: "Join Founders Club" })).toBeInTheDocument();
    expect(nickname()).toHaveValue("Ed Park");
  });

  it("offers a Member with an Account their way in: signing in with their email", async () => {
    fetchMock.mockResolvedValueOnce(nameMatch({ account: true, unclaimed: false, guest: false }));
    await joinAs("Ed Park");

    expect(await screen.findByRole("heading", { name: "Is this you?" })).toBeInTheDocument();
    expect(screen.getByText("Someone in Founders Club is already called Ed Park.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in with your email" })).toHaveAttribute(
      "href",
      "/sign-in?next=%2Fjoin%2Flive-token",
    );
    expect(screen.queryByText(/Invite/)).not.toBeInTheDocument();
    expect(signIn).not.toHaveBeenCalled();
  });

  it("tells an Unclaimed Member to ask for their Invite", async () => {
    fetchMock.mockResolvedValueOnce(nameMatch({ account: false, unclaimed: true, guest: false }));
    await joinAs("Ed Park");

    expect(await screen.findByText("If that's you, ask a member or an Admin for your Invite.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Sign in with your email" })).not.toBeInTheDocument();
  });

  it("tells a Guest on another phone to ask an Admin", async () => {
    fetchMock.mockResolvedValueOnce(nameMatch({ account: false, unclaimed: false, guest: true }));
    await joinAs("Ed Park");

    expect(
      await screen.findByText("If you joined as a Guest on another phone, ask an Admin to reconnect you."),
    ).toBeInTheDocument();
  });

  it('carries on with "I\'m a different Ed Park", making a new Guest', async () => {
    fetchMock.mockResolvedValueOnce(nameMatch({ account: true, unclaimed: true, guest: false })).mockResolvedValueOnce(guestMade);
    await joinAs("Ed Park");

    fireEvent.click(await screen.findByRole("button", { name: "I'm a different Ed Park" }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenLastCalledWith(
        "/api/join",
        expect.objectContaining({
          body: JSON.stringify({ token: "live-token", name: "Ed Park", differentPerson: true }),
        }),
      ),
    );
    await waitFor(() => expect(signIn).toHaveBeenCalledWith("guest", { redirect: false }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/command"));
  });
});

it("signs a Guest whose session ended back in first, instead of making another Guest (#60)", async () => {
  cookieNames = ["vector_guest"];
  await expect(open()).rejects.toThrow("redirect:/sign-in/guest?next=%2Fjoin%2Flive-token");
});

describe("signed in", () => {
  beforeEach(() => {
    jest.mocked(getServerSession).mockResolvedValue({ user: { id: "u-riley", role: "user" } } as never);
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ status: "joined", clubName: "Founders Club" }) });
  });

  it("joins with one tap, without a Nickname, and goes Home", async () => {
    await open();
    expect(screen.getByRole("heading", { level: 1, name: "Join Founders Club" })).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByText("Already have an Account?")).not.toBeInTheDocument();
    expectNoBack();

    fireEvent.click(screen.getByRole("button", { name: "Join Founders Club" }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/join",
        expect.objectContaining({ body: JSON.stringify({ token: "live-token" }) }),
      ),
    );
    await waitFor(() => expect(push).toHaveBeenCalledWith("/command"));
    expect(signIn).not.toHaveBeenCalled();
  });

  it("sends an Account with no Player yet to find its name, which makes it a Member", async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ status: "no_player", clubName: "Founders Club" }) });
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Join Founders Club" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/setup"));
  });
});

describe("signed in, in a Club with Unclaimed Players (#134)", () => {
  const PLAYERS = [
    { id: "p-rq", name: "Riley Q", matchCount: 14, lastPlayed: "2026-12-19T18:00:00.000Z", likely: true },
    { id: "p-rileyb", name: "riley b", matchCount: 1, lastPlayed: "2026-10-02T18:00:00.000Z", likely: true },
    { id: "p-quinn", name: "R. Quinn", matchCount: 6, lastPlayed: "2026-11-30T18:00:00.000Z", likely: false },
    { id: "p-rileigh", name: "Rileigh", matchCount: 0, lastPlayed: null, likely: false },
  ];
  const search = () => screen.getByRole("textbox", { name: "Find the Player recorded for you" });
  const ask = () => screen.getByRole("button", { name: "Ask to add their Matches" });
  const shown = () => screen.queryAllByRole("radio").map((r) => r.textContent);
  const replies = (body: object) => fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => body });

  beforeEach(() => {
    jest.mocked(getServerSession).mockResolvedValue({ user: { id: "u-riley", role: "user" } } as never);
    jest.mocked(playedHereBefore).mockResolvedValue(PLAYERS);
    replies({ status: "joined", clubName: "Founders Club" });
  });

  it("asks straight away: the title and its line, the search, the likely ones, the two buttons and the note, in that order, with no Back", async () => {
    await open();
    expect(playedHereBefore).toHaveBeenCalledWith("u-riley", "founders-club");
    expectInOrder([
      screen.getByRole("heading", { level: 1, name: "Played here before?" }),
      screen.getByText("If your Matches in Founders Club were recorded under another name, find it here."),
      search(),
      screen.getByRole("radiogroup"),
      ask(),
      screen.getByRole("button", { name: "No, I'm new here" }),
      screen.getByText("A Club Admin checks first. You join either way."),
    ]);
    expect(screen.queryByRole("button", { name: "Join Founders Club" })).not.toBeInTheDocument();
    expectNoBack();
  });

  it("lists the likely ones before anything is typed, each with its Matches and when it last played", async () => {
    await open();
    expect(shown()).toEqual([
      expect.stringMatching(/^Riley Q.*14 Matches · last played Dec 19/),
      expect.stringMatching(/^riley b.*1 Match · last played Oct 2/),
    ]);
  });

  it("finds any of the Club's Unclaimed Players whose Nickname contains what's typed, ignoring case", async () => {
    await open();
    fireEvent.change(search(), { target: { value: "quinn" } });
    expect(shown()).toEqual([expect.stringMatching(/^R\. Quinn.*6 Matches · last played Nov 30/)]);
    fireEvent.change(search(), { target: { value: "rileigh" } });
    expect(shown()).toEqual(["Rileigh0 Matches"]);
  });

  it("says when no one is found", async () => {
    await open();
    fireEvent.change(search(), { target: { value: "Zed" } });
    expect(shown()).toEqual([]);
    expect(screen.getByText("No Player recorded in Founders Club has that name.")).toBeInTheDocument();
  });

  it("asks once one is picked, and goes Home to say so", async () => {
    replies({ status: "joined", clubName: "Founders Club", asked: true });
    await open();
    expect(ask()).toBeDisabled();

    const row = screen.getByRole("radio", { name: /Riley Q/ });
    fireEvent.click(row);
    expect(row).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: /riley b/ })).toHaveAttribute("aria-checked", "false");
    fireEvent.click(ask());

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/join",
        expect.objectContaining({ body: JSON.stringify({ token: "live-token", mergePlayerId: "p-rq" }) }),
      ),
    );
    await waitFor(() => expect(push).toHaveBeenCalledWith("/command?askedAbout=p-rq"));
  });

  it("can't ask about a Player the search has hidden", async () => {
    await open();
    fireEvent.click(screen.getByRole("radio", { name: /Riley Q/ }));
    fireEvent.change(search(), { target: { value: "quinn" } });
    expect(ask()).toBeDisabled();
  });

  it("goes Home with no notice when nothing could be asked, as the Player was claimed meanwhile", async () => {
    await open();
    fireEvent.click(screen.getByRole("radio", { name: /Riley Q/ }));
    fireEvent.click(ask());
    await waitFor(() => expect(push).toHaveBeenCalledWith("/command"));
  });

  it('"No, I\'m new here" only joins, and goes Home', async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "No, I'm new here" }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/join",
        expect.objectContaining({ body: JSON.stringify({ token: "live-token", newHere: true }) }),
      ),
    );
    await waitFor(() => expect(push).toHaveBeenCalledWith("/command"));
  });

  it("says when joining failed, in a notice", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500, json: async () => ({}) });
    await open();
    fireEvent.click(screen.getByRole("button", { name: "No, I'm new here" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't join Founders Club");
  });
});

describe("signed in, when the Club gained Unclaimed Players after the page opened (#134)", () => {
  it("asks then, rather than going Home without joining", async () => {
    jest.mocked(getServerSession).mockResolvedValue({ user: { id: "u-riley", role: "user" } } as never);
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        status: "played_here",
        clubName: "Founders Club",
        players: [{ id: "p-rq", name: "Riley Q", matchCount: 2, lastPlayed: null, likely: true }],
      }),
    });
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Join Founders Club" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Played here before?" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Riley Q/ })).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });
});

describe("a replaced or unknown link", () => {
  beforeEach(() => jest.mocked(clubForJoinToken).mockResolvedValue(null));

  it("is an empty screen: the alert icon, the link no longer works, ask a member", async () => {
    await open("old-token");

    const title = screen.getByRole("heading", { name: "This link no longer works" });
    expect(screen.getByText("Ask a member for the current one.")).toBeInTheDocument();
    expect(title.closest(".card")?.querySelector("svg")).not.toBeNull();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("ends with the way to sign in, and no Back", async () => {
    await open("old-token");

    expectInOrder([
      screen.getByRole("heading", { name: "This link no longer works" }),
      screen.getByText("Already have an Account?"),
      screen.getByRole("link", { name: "Sign in" }),
    ]);
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in");
    expectNoBack();
  });
});
