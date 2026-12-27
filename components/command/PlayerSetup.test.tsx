/**
 * The setup screen for an Account with no Player. An email never verified
 * (from before codes) is verified with an emailed code (#56). Nobody claims a
 * Player here any more (#70): it says to ask for an Invite. Every name and
 * email is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const refresh = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ push: jest.fn(), refresh }) }));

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
