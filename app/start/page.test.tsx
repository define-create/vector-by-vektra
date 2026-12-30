/**
 * The Start screen (#96, #126): what someone signed out sees first. The top
 * bar, the title, the Nickname field and Start tracking; then a card with
 * Sign in and See the Demo, how to join a Club, and the maker's line.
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

const inOrder = (els: HTMLElement[]) => {
  for (let i = 1; i < els.length; i++) {
    expect(els[i - 1].compareDocumentPosition(els[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  }
};

it("shows the wordmark, the title and its line, Nickname, Start tracking, the card, the Join line and the maker's line, in that order", () => {
  render(<StartPage />);
  inOrder([
    screen.getByText("Vector"),
    screen.getByRole("heading", { level: 1, name: "Track your doubles games." }),
    screen.getByText("Record a Match in seconds. Ratings, Leaderboards and Podiums build as you play."),
    screen.getByRole("textbox", { name: "Nickname" }),
    screen.getByRole("button", { name: "Start tracking your games" }),
    screen.getByText("No email needed. Add one later to keep your Account on every phone."),
    screen.getByRole("link", { name: /Sign in/ }),
    screen.getByRole("link", { name: /See the Demo/ }),
    screen.getByText("Got a Club's link or QR code? Open it to join."),
    screen.getByRole("link", { name: "vektrahq.com" }),
  ]);
});

it("has no Back, as there's no step before Start", () => {
  render(<StartPage />);
  expect(screen.queryByRole("link", { name: "Back" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
});

it("labels the field Nickname, with its placeholder and help line", () => {
  render(<StartPage />);
  const field = screen.getByRole("textbox", { name: "Nickname" });
  expect(field).toHaveAttribute("placeholder", "Your nickname");
  expect(field).toHaveAccessibleDescription("Other Players see it on Matches and Leaderboards.");
});

it("opens Sign in and the Demo from the card's rows, each saying what it is", () => {
  render(<StartPage />);
  const signInRow = screen.getByRole("link", { name: /Sign in/ });
  const demoRow = screen.getByRole("link", { name: /See the Demo/ });
  expect(signInRow).toHaveAttribute("href", "/sign-in");
  expect(signInRow).toHaveTextContent("Already have an Account");
  expect(demoRow).toHaveAttribute("href", "/demo");
  expect(demoRow).toHaveTextContent("A Club after six months of play");
});

it("links vektrahq.com once, in the maker's line, and not to registering with a password", () => {
  render(<StartPage />);
  const hrefs = screen.getAllByRole("link").map((a) => a.getAttribute("href"));
  expect(hrefs.filter((h) => h === "https://vektrahq.com")).toHaveLength(1);
  expect(screen.getByRole("link", { name: "vektrahq.com" }).closest("p")).toHaveTextContent(
    "Vector is made by Vektra · vektrahq.com",
  );
  expect(hrefs).not.toContain("/register");
});

it("makes a Guest with the name, signs in, and opens the first Match", async () => {
  fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ status: "guest" }) });
  render(<StartPage />);
  fireEvent.change(screen.getByRole("textbox", { name: "Nickname" }), { target: { value: "Sam Rivera" } });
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
  fireEvent.change(screen.getByRole("textbox", { name: "Nickname" }), { target: { value: "x" } });
  fireEvent.click(screen.getByRole("button", { name: "Start tracking your games" }));
  expect(await screen.findByText("Enter your name, up to 50 characters.")).toBeInTheDocument();
  expect(push).not.toHaveBeenCalled();
});
