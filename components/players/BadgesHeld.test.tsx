/**
 * Your Badges on Profile (#90, #110, #111): each Badge a Player holds, with
 * its drawing, its Club ("Every Club" for one that shows everywhere), what it
 * means, and the note that came with it. Nothing for a Player who holds none.
 * Each has "Show beside my name"; the section counts how many of the 2 places
 * are taken, and choosing a third asks which to swap out. Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const mockRefresh = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mockRefresh }) }));

import type { HeldBadge } from "@/lib/services/honours";
import { BadgesHeld } from "./BadgesHeld";

const founders: HeldBadge = { givenId: "g-1", id: "honour_founders", kind: "honour", name: "Founders", description: "Here from the start.", clubName: null, note: null, chosen: false };
const sport: HeldBadge = { givenId: "g-2", id: "honour_good_sport", kind: "honour", name: "Good Sport", description: "Plays the right way.", clubName: "River Smashers", note: "Always calls it fair", chosen: false };
const champion: HeldBadge = { givenId: "g-3", id: "honour_club_champion", kind: "honour", name: "Club Champion", description: null, clubName: "River Smashers", note: null, chosen: false };

const fetchMock = jest.fn();
beforeEach(() => {
  jest.clearAllMocks();
  fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true }) });
  global.fetch = fetchMock as unknown as typeof fetch;
});

const row = (name: string) =>
  within(screen.getByRole("list", { name: "Your Badges" })).getAllByRole("listitem").find((li) => within(li).queryByText(name))!;
const sent = () => fetchMock.mock.calls.map(([url, init]) => [url, JSON.parse((init as RequestInit).body as string)]);

it("shows each Badge with its drawing, Club, what it means and its note", () => {
  render(<BadgesHeld badges={[founders, sport]} />);

  expect(screen.getByText("Your Badges")).toBeInTheDocument();
  expect(within(row("Founders")).getByRole("img", { name: "Founders" })).toHaveAttribute("width", "32");
  expect(row("Founders")).toHaveTextContent("Every Club");
  expect(within(row("Good Sport")).getByRole("img", { name: "Good Sport" })).toBeInTheDocument();
  expect(row("Good Sport")).toHaveTextContent("River Smashers");
  expect(row("Good Sport")).toHaveTextContent("Plays the right way.");
  expect(row("Good Sport")).toHaveTextContent("“Always calls it fair”");
});

it("shows nothing for a Player who holds none", () => {
  const { container } = render(<BadgesHeld badges={[]} />);
  expect(container).toBeEmptyDOMElement();
});

it("counts the places beside the name, and marks the chosen Badges", () => {
  render(<BadgesHeld badges={[founders, { ...sport, chosen: true }]} />);

  expect(screen.getByText("Beside your name: 1 of 2")).toBeInTheDocument();
  expect(within(row("Good Sport")).getByRole("button", { name: "✓ Beside my name" })).toHaveAttribute("aria-pressed", "true");
  expect(within(row("Founders")).getByRole("button", { name: "Show beside my name" })).toHaveAttribute("aria-pressed", "false");
});

it("shows a Badge beside the name, or stops, with one tap", async () => {
  render(<BadgesHeld badges={[founders, { ...sport, chosen: true }]} />);

  fireEvent.click(within(row("Founders")).getByRole("button", { name: "Show beside my name" }));
  await waitFor(() => expect(mockRefresh).toHaveBeenCalledTimes(1));
  fireEvent.click(within(row("Good Sport")).getByRole("button", { name: "✓ Beside my name" }));
  await waitFor(() => expect(mockRefresh).toHaveBeenCalledTimes(2));

  expect(sent()).toEqual([
    ["/api/account/badges/g-1", { show: true }],
    ["/api/account/badges/g-2", { show: false }],
  ]);
});

it("asks which to swap out when both places are taken, and swaps", async () => {
  render(<BadgesHeld badges={[{ ...founders, chosen: true }, { ...sport, chosen: true }, champion]} />);
  expect(screen.getByText("Beside your name: 2 of 2")).toBeInTheDocument();

  fireEvent.click(within(row("Club Champion")).getByRole("button", { name: "Show beside my name" }));

  const prompt = screen.getByRole("dialog", { name: "Swap out which?" });
  expect(prompt).toHaveTextContent("Club Champion will take its place.");
  expect(fetchMock).not.toHaveBeenCalled();
  fireEvent.click(within(prompt).getByRole("button", { name: "Swap out Good Sport" }));

  await waitFor(() => expect(mockRefresh).toHaveBeenCalled());
  expect(sent()).toEqual([["/api/account/badges/g-3", { show: true, swapOut: "g-2" }]]);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("keeps both choices when the swap prompt is closed", () => {
  render(<BadgesHeld badges={[{ ...founders, chosen: true }, { ...sport, chosen: true }, champion]} />);
  fireEvent.click(within(row("Club Champion")).getByRole("button", { name: "Show beside my name" }));

  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Close" }));

  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(fetchMock).not.toHaveBeenCalled();
});

it("says so when the choice couldn't be saved", async () => {
  fetchMock.mockResolvedValue({ ok: false, status: 409, json: async () => ({ error: "Two Badges already show beside your name: choose one to swap out." }) });
  render(<BadgesHeld badges={[founders]} />);

  fireEvent.click(within(row("Founders")).getByRole("button", { name: "Show beside my name" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("Two Badges already show beside your name: choose one to swap out.");
  expect(mockRefresh).not.toHaveBeenCalled();
});
