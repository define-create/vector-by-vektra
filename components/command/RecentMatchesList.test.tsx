/**
 * Home's Recent Matches (#135, #137): the 5 newest Matches as Match rows. Tapping a Match opens its
 * own page, where See the Matchup now lives, so the long-press that opened the Matchup is gone.
 * See all opens Your Matches, every Match, inside the Home tab (#138). Every name is made up.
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

it("has See all beside its label, which opens Your Matches with Home lit", () => {
  render(<RecentMatchesList matches={[MATCH]} />);
  expect(screen.getByRole("link", { name: "See all" })).toHaveAttribute("href", "/matches?from=home");
});

it("has no See all before the first Match", () => {
  render(<RecentMatchesList matches={[]} />);
  expect(screen.queryByRole("link", { name: "See all" })).toBeNull();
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

it("marks a Disputed Match with the Warning status tag, in a row that still opens the Match", () => {
  render(<RecentMatchesList matches={[MATCH]} marks={new Map([["m-1", "disputed"]])} />);
  const row = screen.getByRole("link", { name: /with Jo Park/ });
  expect(row).toHaveAttribute("href", "/match/m-1?from=home");
  expect(screen.getByText("Disputed")).toHaveClass("bg-amber-400/14", "text-warn");
  expect(screen.queryByRole("link", { name: "Edit" })).toBeNull();
  expect(within(screen.getByRole("list")).getAllByRole("link")).toHaveLength(1);
});

it("marks a Match recorded today Edit until midnight, and Edit opens the Edit screen", () => {
  render(<RecentMatchesList matches={[MATCH]} marks={new Map([["m-1", "edit"]])} />);
  const edit = screen.getByRole("link", { name: "Edit" });
  expect(edit).toHaveAttribute("href", "/enter/edit/m-1");
  expect(edit.parentElement).toHaveTextContent(/^Edit · until midnight$/);
  // Beside the row's link, not inside it: the rest of the row still opens the Match's page.
  const row = screen.getByRole("link", { name: /with Jo Park/ });
  expect(row).toHaveAttribute("href", "/match/m-1?from=home");
  expect(row).not.toContainElement(edit);
});

it("puts a marked Match older than the 5 newest on top while its mark lasts", () => {
  const seven = ["m-7", "m-6", "m-5", "m-4", "m-3", "m-2", "m-1"].map((id) => ({ ...MATCH, id, partnerName: `Partner ${id}` }));
  render(<RecentMatchesList matches={seven} marks={new Map([["m-1", "edit"]])} />);
  const rows = screen.getAllByRole("link", { name: /with Partner/ });
  expect(rows.map((r) => r.getAttribute("href"))).toEqual(["m-1", "m-7", "m-6", "m-5", "m-4", "m-3"].map((id) => `/match/${id}?from=home`));
});

it("can leave the rows plain, with no See all, where there are no Match pages, as in the Demo", () => {
  render(<RecentMatchesList matches={[MATCH]} opensMatches={false} />);
  expect(screen.getByText(/^11–7/)).toHaveTextContent("11–7 with Jo Park");
  expect(screen.queryByRole("link")).toBeNull();
});
