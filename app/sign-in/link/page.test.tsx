/**
 * The link in the sign-in email (#55). Opening the page uses nothing, so a
 * work email's link scanner can't use the link up: only pressing Sign in does.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const push = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: jest.fn() }) }));

const signIn = jest.fn();
jest.mock("next-auth/react", () => ({ signIn: (...args: unknown[]) => signIn(...args) }));

import SignInLinkPage from "./page";

const fetchMock = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  global.fetch = fetchMock as unknown as typeof fetch;
  fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });
  signIn.mockResolvedValue({ ok: true, error: null });
  window.history.replaceState(null, "", "/sign-in/link#the-link-token");
});

it("shows a Sign in button, and opening the page sends nothing", async () => {
  render(<SignInLinkPage />);

  expect(await screen.findByRole("button", { name: "Sign in" })).toBeInTheDocument();
  expect(signIn).not.toHaveBeenCalled();
  expect(fetchMock).not.toHaveBeenCalled();
});

it("takes the token out of the address bar once it's read", async () => {
  render(<SignInLinkPage />);
  await screen.findByRole("button", { name: "Sign in" });
  expect(window.location.hash).toBe("");
});

it("signs in with the token when Sign in is pressed, then goes Home", async () => {
  render(<SignInLinkPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Sign in" }));

  await waitFor(() =>
    expect(signIn).toHaveBeenCalledWith("email-link", { token: "the-link-token", redirect: false }),
  );
  await waitFor(() => expect(push).toHaveBeenCalledWith("/command"));
});

it("offers a new code when the link is refused", async () => {
  signIn.mockResolvedValue({ ok: false, error: "CredentialsSignin" });
  render(<SignInLinkPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Sign in" }));

  expect(await screen.findByRole("heading", { level: 1, name: "This link doesn't work any more" })).toBeInTheDocument();
  expect(screen.getByText("It has expired or was already used. Each link works once, for 15 minutes.")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Email me a new code" })).toHaveAttribute("href", "/sign-in");
  expect(push).not.toHaveBeenCalled();
});

it("gives a link that doesn't work the signed-out layout, with no Back", async () => {
  window.history.replaceState(null, "", "/sign-in/link");
  render(<SignInLinkPage />);
  const title = await screen.findByRole("heading", { level: 1, name: "This link doesn't work any more" });
  const line = screen.getByText("It has expired or was already used. Each link works once, for 15 minutes.");
  const button = screen.getByRole("link", { name: "Email me a new code" });
  expect(title.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(line.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.getByText("Vector")).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Back" })).not.toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("offers a new code when the link has no token", async () => {
  window.history.replaceState(null, "", "/sign-in/link");
  render(<SignInLinkPage />);

  expect(await screen.findByRole("link", { name: "Email me a new code" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Sign in" })).not.toBeInTheDocument();
});
