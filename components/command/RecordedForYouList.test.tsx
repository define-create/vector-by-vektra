/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import RecordedForYouList from "./RecordedForYouList";
import type { RecordedMatch } from "@/lib/services/recorded-for-you";

const refresh = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const match = (id: string, over: Partial<RecordedMatch> = {}): RecordedMatch => ({
  id,
  matchDate: "2026-12-12T18:00:00.000Z",
  recordedAt: "2026-12-12T18:05:00.000Z",
  recordedBy: "Gray",
  event: null,
  outcome: "win",
  partner: "Blake",
  opponents: ["Casey", "Drew"],
  score: "11–9",
  disputed: false,
  canDispute: true,
  ...over,
});

const respond = (ok: boolean, body: unknown = {}) =>
  (global.fetch = jest.fn().mockResolvedValue({ ok, json: async () => body }));
const header = () => screen.getByRole("button", { name: /Recorded for you/ });

beforeEach(() => refresh.mockClear());

it("shows the number of Matches and how many are new, closed at first", () => {
  render(<RecordedForYouList matches={[match("m2"), match("m1")]} unseen={1} />);

  expect(header()).toHaveTextContent("Recorded for you (2)");
  expect(header()).toHaveTextContent("1 new");
  expect(header()).toHaveAttribute("aria-expanded", "false");
  expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
});

it("shows each Match when opened, and clears the badge", async () => {
  const matches = [
    match("m2", { outcome: "loss", score: "7–11", event: "Tuesday Ladder" }),
    match("m1", { recordedBy: "Emery" }),
  ];
  respond(true, { matches, unseen: 2 });
  render(<RecordedForYouList matches={matches} unseen={2} />);

  fireEvent.click(header());

  const [first, second] = screen.getAllByRole("listitem");
  expect(first).toHaveTextContent("Dec 12");
  expect(first).toHaveTextContent("LOSS");
  expect(first).toHaveTextContent("7–11");
  expect(first).toHaveTextContent("with Blake · vs. Casey & Drew");
  expect(first).toHaveTextContent("Recorded by Gray on Sat, Dec 12 at 1:05 PM · Tuesday Ladder");
  expect(second).toHaveTextContent("WIN");
  expect(second).toHaveTextContent("Recorded by Emery");
  expect(header()).not.toHaveTextContent("new");
  expect(global.fetch).toHaveBeenCalledWith("/api/matches/recorded-for-you", { method: "POST" });
  await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
});

it("shows a Match recorded since the page loaded", async () => {
  respond(true, { matches: [match("m2"), match("m1")], unseen: 1 });
  render(<RecordedForYouList matches={[match("m1")]} unseen={0} />);

  fireEvent.click(header());

  await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(2));
  expect(refresh).not.toHaveBeenCalled();
});

it("still shows the list when opening it can't be saved", async () => {
  global.fetch = jest.fn().mockRejectedValue(new Error("offline"));
  render(<RecordedForYouList matches={[match("m1")]} unseen={1} />);

  fireEvent.click(header());

  await waitFor(() => expect(global.fetch).toHaveBeenCalled());
  expect(screen.getAllByRole("listitem")).toHaveLength(1);
  expect(refresh).not.toHaveBeenCalled();
});

it("closes again", async () => {
  respond(true, { matches: [match("m1")], unseen: 0 });
  render(<RecordedForYouList matches={[match("m1")]} unseen={0} />);

  fireEvent.click(header());
  await waitFor(() => expect(global.fetch).toHaveBeenCalled());
  fireEvent.click(header());

  expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
  expect(global.fetch).toHaveBeenCalledTimes(1);
});

it("shows nothing when nobody recorded a Match for you", () => {
  const { container } = render(<RecordedForYouList matches={[]} unseen={0} />);

  expect(container).toBeEmptyDOMElement();
});
