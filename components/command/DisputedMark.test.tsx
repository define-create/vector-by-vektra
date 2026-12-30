/**
 * @jest-environment jsdom
 *
 * The Disputed mark on every list that shows a Match to its Players, and the
 * proposal it opens (#47): the Warning status tag everywhere (#140).
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen } from "@testing-library/react";
import { RecentMatchesList } from "./RecentMatchesList";
import { EventMatchList } from "@/components/events/EventMatchList";
import HistoryCard from "@/components/matchups/HistoryCard";

jest.mock("next/navigation", () => ({ useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }) }));

const DATE = "2026-12-18T18:00:00.000Z";

/**
 * Two Matches are listed, and only m1 is disputed. Its mark opens the Match, with the tab it was
 * opened from lit (#135).
 */
function expectOnlyM1Marked(from: "home" | "stats" = "home") {
  const marks = screen.getAllByRole("link", { name: "Disputed" });
  expect(marks.map((a) => a.getAttribute("href"))).toEqual([`/match/m1?from=${from}`]);
  expect(screen.getByText("Disputed")).toHaveClass("bg-amber-400/14", "text-warn");
}

it("marks Recent Matches", () => {
  const match = (id: string) => ({
    id,
    matchDate: DATE,
    outcome: "win" as const,
    partnerName: "Blake",
    partnerId: "p2",
    opponentNames: ["Casey", "Drew"],
    opponentIds: ["p3", "p4"],
    score: "11–9",
    tag: null,
    ratingDelta: 4,
  });
  render(<RecentMatchesList matches={[match("m1"), match("m2")]} marks={new Map([["m1", "disputed"]])} />);
  // Each row opens its Match (#135), so the mark is in m1's row, not a link of its own.
  const marks = screen.getAllByText("Disputed");
  expect(marks.map((m) => m.closest("a")?.getAttribute("href"))).toEqual(["/match/m1?from=home"]);
  expect(marks[0]).toHaveClass("bg-amber-400/14", "text-warn");
});

it("marks an Event's Matches", () => {
  const match = (id: string, disputed: boolean) => ({
    id,
    matchDate: DATE,
    team1Names: ["Avery", "Blake"],
    team2Names: ["Casey", "Drew"],
    team1Won: true,
    score: "11–9",
    disputed,
  });
  render(<EventMatchList matches={[match("m1", true), match("m2", false)]} />);
  expectOnlyM1Marked("stats");
});

it("marks Head-to-Head history", () => {
  const row = (matchId: string, disputed: boolean) => ({
    matchId,
    disputed,
    date: "2026-12-18",
    result: "W" as const,
    score: "11–9",
    delta: 1,
  });
  render(<HistoryCard history={[row("m1", true), row("m2", false)]} record="2–0" avgMargin={1} />);
  expectOnlyM1Marked("stats");
});
