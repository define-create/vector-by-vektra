/**
 * Home's Recent Matches (#135, #137): the 5 newest Matches as Match rows. Tapping a Match opens its
 * own page, where See the Matchup now lives, so the long-press that opened the Matchup is gone.
 * Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { fireEvent, render, screen, within } from "@testing-library/react";

const push = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

import { RecentMatchesList } from "./RecentMatchesList";
import type { LastMatch } from "@/lib/services/command";

const MATCH: LastMatch = {
  id: "m-1",
  matchDate: "2026-12-21T17:00:00Z",
  outcome: "win",
  partnerName: "Jo Park",
  partnerId: "p-jo",
  opponentNames: ["Lee Ortiz", "Kit Moss"],
  opponentIds: ["p-lee", "p-kit"],
  score: "11–7",
  tag: null,
  ratingDelta: 12,
};

it("shows the 5 newest Matches as Match rows, newest first, under its label", () => {
  // The read hands them over newest first.
  const seven = ["m-7", "m-6", "m-5", "m-4", "m-3", "m-2", "m-1"].map((id, i) => ({ ...MATCH, id, partnerName: `Partner ${7 - i}` }));
  render(<RecentMatchesList matches={seven} />);
  const list = screen.getByRole("list", { name: "Recent Matches" });
  const rows = within(list).getAllByRole("link");
  expect(rows.map((r) => r.getAttribute("href"))).toEqual(["m-7", "m-6", "m-5", "m-4", "m-3"].map((id) => `/match/${id}?from=home`));
});

it("opens a Match's page when its row is tapped", () => {
  render(<RecentMatchesList matches={[MATCH]} />);
  const row = screen.getByRole("link", { name: /with Jo Park/ });
  expect(row).toHaveAttribute("href", "/match/m-1?from=home");
});

it("no longer opens the Matchup on a long press", () => {
  jest.useFakeTimers();
  render(<RecentMatchesList matches={[MATCH]} />);
  const row = screen.getByRole("link", { name: /with Jo Park/ });
  fireEvent.touchStart(row);
  jest.advanceTimersByTime(1000);
  fireEvent.contextMenu(row);
  expect(push).not.toHaveBeenCalled();
  jest.useRealTimers();
});

it("keeps the Disputed mark in the row without a link inside the link", () => {
  render(<RecentMatchesList matches={[MATCH]} disputedIds={["m-1"]} />);
  const row = screen.getByRole("link", { name: /Disputed/ });
  expect(row).toHaveAttribute("href", "/match/m-1?from=home");
  expect(row.querySelector("a")).toBeNull();
  expect(screen.getAllByRole("link")).toHaveLength(1);
});

it("can leave the rows plain where there are no Match pages, as in the Demo", () => {
  render(<RecentMatchesList matches={[MATCH]} opensMatches={false} />);
  expect(screen.getByText(/^11–7/)).toHaveTextContent("11–7 with Jo Park");
  expect(screen.queryByRole("link")).toBeNull();
});
