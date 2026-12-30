/**
 * Creating an Account is the emailed-code flow (#56): no password, no
 * verification email. Every email is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const push = jest.fn();
let params = new URLSearchParams();
jest.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: jest.fn() }),
  useSearchParams: () => params,
}));

const signIn = jest.fn();
jest.mock("next-auth/react", () => ({ signIn: (...args: unknown[]) => signIn(...args) }));

import RegisterPage from "./page";

const fetchMock = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  params = new URLSearchParams();
  localStorage.clear();
  global.fetch = fetchMock as unknown as typeof fetch;
  fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ message: "Check your email." }) });
  signIn.mockResolvedValue({ ok: true, error: null });
});

it("asks only for an email, then signs the new Account in with the emailed code", async () => {
  render(<RegisterPage />);
  expect(screen.queryByPlaceholderText(/password/i)).not.toBeInTheDocument();

  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "jordan@example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "Email me a code" }));
  const first = (await screen.findAllByRole("textbox", { name: /digit/i }))[0];
  fireEvent.change(first, { target: { value: "482913" } });

  await waitFor(() =>
    expect(signIn).toHaveBeenCalledWith("email-code", { email: "jordan@example.com", code: "482913", redirect: false }),
  );
  await waitFor(() => expect(push).toHaveBeenCalledWith("/command"));
  expect(fetchMock).not.toHaveBeenCalledWith("/api/auth/register", expect.anything());
});

it("links to nothing about verification emails", () => {
  render(<RegisterPage />);
  expect(screen.queryByText(/verif/i)).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in");
});

it("keeps an Invite for after signing in", () => {
  params = new URLSearchParams("inviteToken=inv-123");
  render(<RegisterPage />);
  expect(localStorage.getItem("pendingInviteToken")).toBe("inv-123");
  expect(screen.getByText("Invite found")).toBeInTheDocument();
});

it("keeps its own look for the code step: Small green quiet buttons side by side (#127 leaves it as it was)", async () => {
  render(<RegisterPage />);
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "jordan@example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "Email me a code" }));
  await screen.findAllByRole("textbox", { name: /digit/i });

  for (const name of ["Send a new code", "Use a different email"]) {
    const classes = screen.getByRole("button", { name }).className.split(/\s+/);
    expect(classes).toEqual(expect.arrayContaining(["min-h-9", "text-action-text"]));
  }
});

it("shows Too many tries on the Email field, as before", async () => {
  fetchMock.mockResolvedValue({ ok: false, status: 429, json: async () => ({}) });
  render(<RegisterPage />);
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "jordan@example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "Email me a code" }));

  await waitFor(() => expect(screen.getByLabelText("Email")).toHaveAccessibleDescription("Too many tries. Wait a minute and try again."));
});
