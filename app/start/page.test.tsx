/**
 * The Start screen (#96): what someone signed out sees first. A name field
 * and Start tracking, then how to join a Club, Sign in, and vektrahq.com.
 * Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const push = jest.fn();
jest.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: jest.fn() }),
}));

const signIn = jest.fn();
jest.mock("next-auth/react", () => ({ signIn: (...args: unknown[]) => signIn(...args) }));

import StartPage from "./page";

const fetchMock = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = fetchMock as unknown as typeof fetch;
  signIn.mockResolvedValue({ ok: true, error: null });
});

it("shows the name field and Start tracking first, then the Join link line, Sign in and vektrahq.com", () => {
  render(<StartPage />);
  const name = screen.getByLabelText("What's your nickname (visible to others)?");
  const start = screen.getByRole("button", { name: "Start tracking your games" });
  const join = screen.getByText("Got a Club's link or QR code? Open it to join.");
  const signInLink = screen.getByRole("link", { name: "Sign in" });
  const site = screen.getByRole("link", { name: "vektrahq.com" });

  const order = [name, start, join, signInLink, site];
  for (let i = 1; i < order.length; i++) {
    expect(order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  }
  expect(signInLink).toHaveAttribute("href", "/sign-in");
  expect(site).toHaveAttribute("href", "https://vektrahq.com");
});

it("leads to neither the Demo nor registering with a password", () => {
  render(<StartPage />);
  const hrefs = screen.getAllByRole("link").map((a) => a.getAttribute("href"));
  expect(hrefs).not.toContain("/demo");
  expect(hrefs).not.toContain("/register");
});

it("makes a Guest with the name, signs in, and opens the first Match", async () => {
  fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ status: "guest" }) });
  render(<StartPage />);
  fireEvent.change(screen.getByLabelText("What's your nickname (visible to others)?"), { target: { value: "Sam Rivera" } });
  fireEvent.click(screen.getByRole("button", { name: "Start tracking your games" }));

  await waitFor(() => expect(push).toHaveBeenCalledWith("/enter"));
  expect(fetchMock).toHaveBeenCalledWith(
    "/api/start",
    expect.objectContaining({ method: "POST", body: JSON.stringify({ name: "Sam Rivera" }) }),
  );
  expect(signIn).toHaveBeenCalledWith("guest", { redirect: false });
});

it("says what went wrong, and stays", async () => {
  fetchMock.mockResolvedValue({ ok: false, status: 400, json: async () => ({ error: "Enter your name, up to 50 characters." }) });
  render(<StartPage />);
  fireEvent.change(screen.getByLabelText("What's your nickname (visible to others)?"), { target: { value: "x" } });
  fireEvent.click(screen.getByRole("button", { name: "Start tracking your games" }));
  expect(await screen.findByText("Enter your name, up to 50 characters.")).toBeInTheDocument();
  expect(push).not.toHaveBeenCalled();
});
