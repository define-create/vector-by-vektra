/**
 * Signing out. A Guest has no email to sign back in with, so it's warned
 * first, and its device secret is forgotten so it isn't signed back in (#60).
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const signOut = jest.fn();
jest.mock("next-auth/react", () => ({ signOut: (...args: unknown[]) => signOut(...args) }));

import { SignOutButton } from "./SignOutButton";

const fetchMock = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = fetchMock as unknown as typeof fetch;
  fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });
});

it("signs an Account with an email out at once", async () => {
  render(<SignOutButton guest={false} />);
  fireEvent.click(screen.getByRole("button", { name: "Sign Out" }));
  await waitFor(() => expect(signOut).toHaveBeenCalledWith({ callbackUrl: "/start" }));
});

it("warns a Guest, then forgets it on this device and signs out", async () => {
  render(<SignOutButton guest />);
  fireEvent.click(screen.getByRole("button", { name: "Sign Out" }));

  expect(screen.getByText(/you can't sign back in to a guest/i)).toBeInTheDocument();
  expect(signOut).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "Sign out anyway" }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/auth/guest", { method: "DELETE" }));
  await waitFor(() => expect(signOut).toHaveBeenCalledWith({ callbackUrl: "/start?guest=ended" }));
});

it("lets a Guest stay", () => {
  render(<SignOutButton guest />);
  fireEvent.click(screen.getByRole("button", { name: "Sign Out" }));
  fireEvent.click(screen.getByRole("button", { name: "Stay" }));

  expect(screen.getByRole("button", { name: "Sign Out" })).toBeInTheDocument();
  expect(signOut).not.toHaveBeenCalled();
});
