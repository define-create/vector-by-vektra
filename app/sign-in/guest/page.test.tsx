/**
 * A Guest whose session ended is signed back in silently from its device's
 * cookie, then returned to the page (#60).
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const replace = jest.fn();
let params = new URLSearchParams();
jest.mock("next/navigation", () => ({
  useRouter: () => ({ replace, refresh: jest.fn() }),
  useSearchParams: () => params,
}));

const signIn = jest.fn();
jest.mock("next-auth/react", () => ({ signIn: (...args: unknown[]) => signIn(...args) }));

import GuestReturnPage from "./page";

const fetchMock = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  params = new URLSearchParams("next=/stats?tab=events");
  global.fetch = fetchMock as unknown as typeof fetch;
  fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });
});

it("signs the Guest back in and returns to the page", async () => {
  signIn.mockResolvedValue({ ok: true, error: null });
  render(<GuestReturnPage />);

  await waitFor(() => expect(signIn).toHaveBeenCalledWith("guest", { redirect: false }));
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/stats?tab=events"));
  expect(signIn).toHaveBeenCalledTimes(1);
});

it("never returns to another site", async () => {
  params = new URLSearchParams("next=//elsewhere.example");
  signIn.mockResolvedValue({ ok: true, error: null });
  render(<GuestReturnPage />);
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/command"));
});

it("forgets a Guest that can't sign in any more, and goes to the Start screen (#96)", async () => {
  signIn.mockResolvedValue({ ok: false, error: "CredentialsSignin" });
  render(<GuestReturnPage />);

  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/auth/guest", { method: "DELETE" }));
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/start?guest=ended"));
});

it.each(["/invite/tok-1", "/join/tok-2"])(
  "forgets a Guest that can't sign in any more, and goes back to %s, where a newcomer can still get in (#67)",
  async (page) => {
    params = new URLSearchParams(`next=${encodeURIComponent(page)}`);
    signIn.mockResolvedValue({ ok: false, error: "CredentialsSignin" });
    render(<GuestReturnPage />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/auth/guest", { method: "DELETE" }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith(page));
  },
);

it.each([
  ["the server failed", { ok: false, error: "Callback", status: 500 }],
  ["too many tries", { ok: false, error: "Too many requests", status: 429 }],
])("keeps the Guest when %s, and offers to try again", async (_why, result) => {
  signIn.mockResolvedValueOnce(result).mockResolvedValueOnce({ ok: true, error: null });
  render(<GuestReturnPage />);

  fireEvent.click(await screen.findByRole("button", { name: "Try again" }));

  await waitFor(() => expect(replace).toHaveBeenCalledWith("/stats?tab=events"));
  expect(fetchMock).not.toHaveBeenCalled();
});

it("keeps the Guest when the phone is offline", async () => {
  signIn.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  render(<GuestReturnPage />);

  expect(await screen.findByRole("button", { name: "Try again" })).toBeInTheDocument();
  expect(fetchMock).not.toHaveBeenCalled();
  expect(replace).not.toHaveBeenCalled();
});
