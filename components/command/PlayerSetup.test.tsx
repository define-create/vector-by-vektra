/**
 * The setup screen for an Account with no Player. An email never verified
 * (from before codes) is verified with an emailed code (#56). Nobody claims a
 * Player here any more (#70): it says to ask for an Invite. Every name and
 * email is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";

const refresh = jest.fn();
const push = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));

const signIn = jest.fn();
jest.mock("next-auth/react", () => ({ signIn: (...args: unknown[]) => signIn(...args) }));

import { PlayerSetup } from "./PlayerSetup";

const fetchMock = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = fetchMock as unknown as typeof fetch;
  fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ message: "Check your email." }) });
  signIn.mockResolvedValue({ ok: true, error: null });
});

it("verifies the email with a code sent to it, then shows the setup", async () => {
  render(<PlayerSetup emailVerified={false} userDisplayName="riley" userEmail="riley@example.com" />);
  expect(screen.queryByText(/resend/i)).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Email me a code" }));
  await waitFor(() =>
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/email-code",
      expect.objectContaining({ body: JSON.stringify({ email: "riley@example.com" }) }),
    ),
  );
  fireEvent.change((await screen.findAllByRole("textbox", { name: /digit/i }))[0], { target: { value: "482913" } });

  await waitFor(() =>
    expect(signIn).toHaveBeenCalledWith("email-code", { email: "riley@example.com", code: "482913", redirect: false }),
  );
  await waitFor(() => expect(refresh).toHaveBeenCalled());
});

describe("claiming needs an Invite (#70)", () => {
  const SIMILAR = [{ id: "p-riley", displayName: "Riley Shore", rating: 1000, matchCount: 12 }];

  beforeEach(() => {
    fetchMock.mockImplementation(async (url: string) => ({
      ok: true,
      status: 200,
      json: async () => (url.startsWith("/api/players/search") ? { players: SIMILAR } : {}),
    }));
  });

  it("says to ask for an Invite, with no name search to claim from", () => {
    render(<PlayerSetup emailVerified userDisplayName="riley" />);

    expect(screen.getByText("Ask someone you played with, or an Admin, for your Invite.", { exact: false })).toBeInTheDocument();
    expect(screen.queryByPlaceholderText("Type your (nick) name…")).not.toBeInTheDocument();
  });

  it("names look-alike Players before making a new one, without offering to claim them", async () => {
    render(<PlayerSetup emailVerified userDisplayName="riley" />);

    expect(await screen.findByText("Riley Shore")).toBeInTheDocument();
    expect(screen.getByText(/If one of these is you, ask for your Invite instead/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "This is me" })).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/claim"))).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "None of these are me — start as a new Player" }));
    expect(screen.getByRole("button", { name: "Create my Player" })).toBeInTheDocument();
  });
});

describe("two plain cards (#129)", () => {
  const classesOf = (el: Element) => el.className.split(/\s+/);

  beforeEach(() => {
    fetchMock.mockImplementation(async () => ({ ok: true, status: 200, json: async () => ({ players: [] }) }));
  });

  it("has the title, its line, two cards with Headline titles, and a plain 'or' between them", () => {
    render(<PlayerSetup emailVerified userDisplayName="riley" />);

    expect(classesOf(screen.getByRole("heading", { level: 1, name: "Set up your Player" }))).toContain("text-title");
    expect(screen.getByText("If you've played in any recorded Matches, your stats are already here.")).toBeInTheDocument();

    const played = screen.getByRole("heading", { level: 2, name: "Played here before?" });
    const fresh = screen.getByRole("heading", { level: 2, name: "New here?" });
    for (const title of [played, fresh]) {
      expect(classesOf(title)).toContain("text-headline");
      expect(title.closest(".card")).not.toBeNull();
    }
    expect(played.closest(".card")).toHaveTextContent(
      "Ask someone you played with, or an Admin, for your Invite. Open it on this phone and your Matches join your Account.",
    );
    expect(fresh.closest(".card")).toHaveTextContent("Start as a new Player.");

    const or = screen.getByText("or");
    expect(classesOf(or)).toEqual(expect.arrayContaining(["text-caption", "text-meta"]));
    expect(or.closest(".card")).toBeNull();

    // The numbered circles and the amber OR are gone.
    for (const gone of ["1", "2", "OR"]) expect(screen.queryByText(gone)).not.toBeInTheDocument();
  });

  it("asks for a Nickname with its help line, and the main button creates the Player", async () => {
    render(<PlayerSetup emailVerified userDisplayName="riley" />);

    const nickname = screen.getByRole("textbox", { name: "Nickname" });
    expect(nickname).toHaveValue("riley");
    expect(nickname).toHaveAccessibleDescription("Other Players see it on Matches and Leaderboards.");
    fireEvent.change(nickname, { target: { value: "Riley Quill" } });

    const create = await screen.findByRole("button", { name: "Create my Player" });
    expect(classesOf(create)).toContain("bg-action");
    fireEvent.click(create);

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/players",
        expect.objectContaining({ method: "POST", body: JSON.stringify({ displayName: "Riley Quill" }) }),
      ),
    );
    await waitFor(() => expect(push).toHaveBeenCalledWith("/command"));
  });

  it("lists Unclaimed Players with a similar name in a warning notice, before the Player is made", async () => {
    const lookAlikes = [
      { id: "p-shore", displayName: "Riley Shore", rating: 1000, matchCount: 12 },
      { id: "p-quill", displayName: "Riley Q", rating: 1000, matchCount: 1 },
    ];
    fetchMock.mockImplementation(async (url: string) => ({
      ok: true,
      status: 200,
      json: async () => (url.startsWith("/api/players/search") ? { players: lookAlikes } : {}),
    }));
    render(<PlayerSetup emailVerified userDisplayName="riley" />);

    const warning = await screen.findByRole("status");
    expect(warning.querySelector("svg")).toHaveAttribute("aria-label", "Warning");
    expect(warning).toHaveTextContent("Players with similar names");
    expect(within(warning).getByText("Riley Shore")).toBeInTheDocument();
    expect(within(warning).getByText("12 Matches")).toBeInTheDocument();
    expect(within(warning).getByText("Riley Q")).toBeInTheDocument();
    expect(within(warning).getByText("1 Match")).toBeInTheDocument();
    expect(warning.closest(".card")).toBe(screen.getByRole("heading", { name: "New here?" }).closest(".card"));
    expect(fetchMock).toHaveBeenCalledWith("/api/players/search?q=riley&unclaimed=true&includeStats=true");
    expect(screen.queryByRole("button", { name: "Create my Player" })).not.toBeInTheDocument();
  });
});
