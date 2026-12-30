/**
 * The Match row (docs/design.md › Cards, lists and sheets, #137): one row wherever a Player's
 * Matches are listed. Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import { MatchRow } from "./MatchRow";
import type { LastMatch } from "@/lib/services/command";

// Dec 30, 2026, mid-afternoon in club time.
const NOW = new Date("2026-12-30T20:00:00Z");

const MATCH: LastMatch = {
  id: "m-1",
  matchDate: "2026-12-12T17:00:00Z",
  outcome: "win",
  partnerName: "Jo Park",
  partnerId: "p-jo",
  opponentNames: ["Lee Ortiz", "Kit Moss"],
  opponentIds: ["p-lee", "p-kit"],
  score: "11–7",
  tag: null,
  ratingDelta: 12,
};

function row(match: Partial<LastMatch> = {}, href: string | null = "/match/m-1?from=home") {
  render(
    <ul>
      <MatchRow match={{ ...MATCH, ...match }} href={href} now={NOW} />
    </ul>,
  );
}

it("shows the result, the score with the partner, who they played and when, and the Rating change", () => {
  row();
  expect(screen.getByRole("img", { name: "Win" })).toHaveTextContent("W");
  expect(screen.getByText(/^11–7/)).toHaveTextContent("11–7 with Jo Park");
  expect(screen.getByText("vs Lee Ortiz & Kit Moss · Dec 12")).toBeInTheDocument();
  expect(screen.getByText("+12")).toHaveClass("text-win");
});

it("shows a loss in the loss colour, with a real minus sign", () => {
  row({ outcome: "loss", score: "9–11", ratingDelta: -8.4 });
  expect(screen.getByRole("img", { name: "Loss" })).toHaveTextContent("L");
  expect(screen.getByText("−8")).toHaveClass("text-loss");
});

it("colours a change by the number it shows, so +0 is never in the loss colour", () => {
  row({ ratingDelta: -0.4 });
  expect(screen.getByText("+0")).toHaveClass("text-win");
});

it("says Today for a Match played today, and gives the year for an older one", () => {
  row({ id: "m-today", matchDate: "2026-12-30T15:00:00Z" });
  expect(screen.getByText("vs Lee Ortiz & Kit Moss · Today")).toBeInTheDocument();
  row({ id: "m-old", matchDate: "2025-11-28T17:00:00Z" });
  expect(screen.getByText("vs Lee Ortiz & Kit Moss · Nov 28, 2025")).toBeInTheDocument();
});

it("leaves the change out when the Ratings don't have it yet", () => {
  row({ ratingDelta: null });
  expect(screen.queryByText(/^[+−]\d/)).toBeNull();
});

it("opens the Match's page, with the 34px mark and a chevron", () => {
  row();
  const link = screen.getByRole("link", { name: /with Jo Park/ });
  expect(link).toHaveAttribute("href", "/match/m-1?from=home");
  // The link covers the whole row, so a tap anywhere on it opens the Match (#140).
  expect(link).toHaveClass("after:absolute", "after:inset-0");
  const whole = link.closest("li")!;
  expect(whole).toHaveClass("relative", "min-h-13");
  expect(screen.getByRole("img", { name: "Win" })).toHaveClass("size-8.5");
  expect(whole.querySelector("svg")).not.toBeNull();
});

it("cuts long names short with … so nothing overlaps", () => {
  row({ partnerName: "Alexandria Montgomery-Whitfield", opponentNames: ["Bartholomew Featherstonehaugh", "Kit Moss"] });
  expect(screen.getByText(/^11–7/)).toHaveTextContent("with Alexandria Montgomery-Whitfield");
  expect(screen.getByText(/^11–7/)).toHaveClass("truncate");
  expect(screen.getByText(/^vs Bartholomew/)).toHaveClass("truncate");
});

it("is plain, with no chevron, where there's no Match page to open, as in the Demo", () => {
  row({}, null);
  expect(screen.queryByRole("link")).toBeNull();
  expect(screen.getByText(/^11–7/)).toHaveTextContent("11–7 with Jo Park");
  expect(document.querySelector("svg")).toBeNull();
});
