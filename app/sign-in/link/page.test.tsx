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

  expect(await screen.findByRole("alert")).toHaveTextContent("This link doesn't work");
  expect(screen.getByRole("alert")).toHaveTextContent("It has expired or was already used.");
  expect(screen.getByRole("link", { name: "Email me a new code" })).toHaveAttribute("href", "/sign-in");
  expect(push).not.toHaveBeenCalled();
});

it("offers a new code when the link has no token", async () => {
  window.history.replaceState(null, "", "/sign-in/link");
  render(<SignInLinkPage />);

  expect(await screen.findByRole("link", { name: "Email me a new code" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Sign in" })).not.toBeInTheDocument();
});
