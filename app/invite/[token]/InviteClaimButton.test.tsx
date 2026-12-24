/**
 * The button on an Invite (#68): it claims the Player, or merges it into the
 * Player you already have, and says which happened, or that an Admin will
 * check first. Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import InviteClaimButton from "./InviteClaimButton";

const push = jest.fn();
const refresh = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));
const signIn = jest.fn();
jest.mock("next-auth/react", () => ({ signIn: (...args: unknown[]) => signIn(...args) }));

function answer(status: number, body: unknown) {
  global.fetch = jest.fn(() =>
    Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) } as Response),
  ) as jest.Mock;
}

beforeEach(() => {
  push.mockReset();
  signIn.mockReset().mockResolvedValue({ ok: true, error: null });
});

it("signs a newcomer in as their new Guest, then goes Home (#67)", async () => {
  answer(200, { ok: true, outcome: "guest" });
  render(<InviteClaimButton token="tok" label="This is me →" />);

  fireEvent.click(screen.getByRole("button", { name: "This is me →" }));

  await waitFor(() => expect(push).toHaveBeenCalledWith("/command"));
  expect(signIn).toHaveBeenCalledWith("guest", { redirect: false });
});

it("still goes Home if that sign-in fails, where the phone's Guest signs in again", async () => {
  signIn.mockResolvedValue({ ok: false, error: "CredentialsSignin" });
  answer(200, { ok: true, outcome: "guest" });
  render(<InviteClaimButton token="tok" label="This is me →" />);

  fireEvent.click(screen.getByRole("button", { name: "This is me →" }));

  await waitFor(() => expect(push).toHaveBeenCalledWith("/command"));
});

it("goes Home once an Account without a Player has claimed it, as before", async () => {
  answer(200, { ok: true, outcome: "claimed" });
  render(<InviteClaimButton token="tok" label="Claim Jo →" />);

  fireEvent.click(screen.getByRole("button", { name: "Claim Jo →" }));

  await waitFor(() => expect(push).toHaveBeenCalledWith("/command"));
  expect(global.fetch).toHaveBeenCalledWith("/api/invite/tok/claim", { method: "POST" });
});

it("says the history was merged", async () => {
  answer(200, { ok: true, outcome: "merged", message: "Jo's Matches are now part of your history." });
  render(<InviteClaimButton token="tok" label="Add Jo's Matches to your history →" />);

  fireEvent.click(screen.getByRole("button", { name: "Add Jo's Matches to your history →" }));

  expect(await screen.findByRole("status")).toHaveTextContent("Jo's Matches are now part of your history.");
  expect(screen.getByRole("link", { name: "Go to Home →" })).toHaveAttribute("href", "/command");
  expect(push).not.toHaveBeenCalled();
});

it("says an Admin will check first", async () => {
  const message = "You and Jo played in the same Match, so an Admin will check before anything is merged.";
  answer(200, { ok: true, outcome: "review", message });
  render(<InviteClaimButton token="tok" label="Add Jo's Matches to your history →" />);

  fireEvent.click(screen.getByRole("button", { name: "Add Jo's Matches to your history →" }));

  expect(await screen.findByRole("status")).toHaveTextContent(message);
});

it("shows why it was refused", async () => {
  answer(403, { error: "You made this Invite, so you can't claim with it. Send it to the person it's for." });
  render(<InviteClaimButton token="tok" label="Add Jo's Matches to your history →" />);

  fireEvent.click(screen.getByRole("button", { name: "Add Jo's Matches to your history →" }));

  expect(await screen.findByText("You made this Invite, so you can't claim with it. Send it to the person it's for.")).toBeInTheDocument();
});
