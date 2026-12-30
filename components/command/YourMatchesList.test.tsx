/**
 * Your Matches (#138): every Match by month, newest first, each month's name a Label above a list
 * of Match rows, with Show more while there are older ones. Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { render, screen, within } from "@testing-library/react";
import { YourMatchesList } from "./YourMatchesList";
import type { LastMatch } from "@/lib/services/command";

const match = (id: string, matchDate: string): LastMatch => ({
  id,
  matchDate,
  outcome: "win",
  partnerName: "Jo Park",
  partnerId: "p-jo",
  opponentNames: ["Lee Ortiz", "Kit Moss"],
  opponentIds: ["p-lee", "p-kit"],
  score: "11–7",
  tag: null,
  ratingDelta: 12,
});

const NOW = new Date("2026-12-30T17:00:00Z");
const MATCHES = [
  match("m-dec-21", "2026-12-21T17:00:00Z"),
  match("m-dec-2", "2026-12-02T17:00:00Z"),
  // 9 pm on Nov 30 in New York is already Dec 1 in UTC: it's played in November.
  match("m-nov-30", "2026-12-01T02:00:00Z"),
  match("m-nov-21", "2026-11-21T17:00:00Z"),
];

it("groups the Matches by month, newest first, each under its month's name", () => {
  render(<YourMatchesList matches={MATCHES} hasMore={false} shown={30} now={NOW} />);
  const lists = screen.getAllByRole("list");
  expect(lists.map((l) => l.getAttribute("aria-labelledby") && document.getElementById(l.getAttribute("aria-labelledby")!)?.textContent)).toEqual([
    "December 2026",
    "November 2026",
  ]);
  const hrefs = (name: string) =>
    within(screen.getByRole("list", { name })).getAllByRole("link").map((r) => r.getAttribute("href"));
  expect(hrefs("December 2026")).toEqual(["/match/m-dec-21?from=home", "/match/m-dec-2?from=home"]);
  expect(hrefs("November 2026")).toEqual(["/match/m-nov-30?from=home", "/match/m-nov-21?from=home"]);
});

it("ends with Show more while there are older Matches, which shows the next 30", () => {
  render(<YourMatchesList matches={MATCHES} hasMore shown={30} openedFrom="home" now={NOW} />);
  expect(screen.getByRole("link", { name: "Show more" })).toHaveAttribute("href", "/matches?from=home&shown=60");
});

it("keeps Show more opened from outside the app as such, so Back still never leaves Vector", () => {
  render(<YourMatchesList matches={MATCHES} hasMore shown={30} openedFrom={undefined} now={NOW} />);
  expect(screen.getByRole("link", { name: "Show more" })).toHaveAttribute("href", "/matches?shown=60");
});

it("has no Show more once every Match is shown", () => {
  render(<YourMatchesList matches={MATCHES} hasMore={false} shown={60} now={NOW} />);
  expect(screen.queryByRole("link", { name: "Show more" })).toBeNull();
});

it("marks a Disputed Match in its row", () => {
  render(<YourMatchesList matches={MATCHES} hasMore={false} shown={30} marks={new Map([["m-dec-2", "disputed"]])} now={NOW} />);
  expect(screen.getByRole("link", { name: /Disputed/ })).toHaveAttribute("href", "/match/m-dec-2?from=home");
  expect(screen.getByText("Disputed")).toHaveClass("text-warn");
});

it("marks a Match recorded today Edit, in its place", () => {
  render(<YourMatchesList matches={MATCHES} hasMore={false} shown={30} marks={new Map([["m-dec-2", "edit"]])} now={NOW} />);
  expect(screen.getByRole("link", { name: "Edit" })).toHaveAttribute("href", "/enter/edit/m-dec-2");
});

it("says where the Matches will be before the first one", () => {
  render(<YourMatchesList matches={[]} hasMore={false} shown={30} now={NOW} />);
  expect(screen.getByText("Your Matches appear here once you record one.")).toBeInTheDocument();
  expect(screen.queryByRole("list")).toBeNull();
});
