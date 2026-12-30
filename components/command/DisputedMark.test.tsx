/**
 * @jest-environment jsdom
 *
 * The Disputed mark on every list that shows a Match to its Players, and the
 * proposal it opens (#47).
 */

import "@testing-library/jest-dom";
import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import EditableMatchesList from "./EditableMatchesList";
import { MatchHistoryList } from "./MatchHistoryList";
import OpenDisputeCard from "./OpenDisputeCard";
import RecordedForYouList from "./RecordedForYouList";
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
  render(<MatchHistoryList matches={[match("m1"), match("m2")]} disputedIds={["m1"]} />);
  // Each row opens its Match (#135), so the mark is in m1's row, not a link of its own.
  const marks = screen.getAllByText("Disputed");
  expect(marks.map((m) => m.closest("a")?.getAttribute("href"))).toEqual(["/match/m1?from=home"]);
});

it("marks Today's matches, beside the link to edit", () => {
  const match = (id: string) => ({
    id,
    recordedAt: DATE,
    expiresAt: "2026-12-19T05:00:00.000Z",
    team1: ["Avery", "Blake"],
    team2: ["Casey", "Drew"],
    score: "11–9",
    event: null,
  });
  render(<EditableMatchesList now={new Date(DATE)} matches={[match("m1"), match("m2")]} disputedIds={["m1"]} />);
  expectOnlyM1Marked();
  expect(screen.getAllByRole("link", { name: /Edit/ })).toHaveLength(2);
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

it("marks Recorded for you, and offers Dispute only where it's possible", () => {
  global.fetch = jest.fn().mockResolvedValue({ ok: false });
  const match = (id: string, disputed: boolean, canDispute: boolean) => ({
    id,
    matchDate: DATE,
    recordedAt: DATE,
    recordedBy: "Gray",
    event: null,
    outcome: "loss" as const,
    partner: "Blake",
    opponents: ["Casey", "Drew"],
    score: "9–11",
    disputed,
    canDispute,
  });
  render(
    <RecordedForYouList matches={[match("m1", true, false), match("m2", false, true), match("m3", false, false)]} unseen={0} />,
  );
  fireEvent.click(screen.getByRole("button", { name: /Recorded for you/ }));

  expectOnlyM1Marked();
  const [, second, third] = screen.getAllByRole("listitem");
  expect(within(second!).getByRole("link", { name: "Dispute the loss 9–11 with Blake" })).toHaveAttribute("href", "/enter/dispute/m2");
  expect(within(third!).queryByRole("link")).not.toBeInTheDocument();
  expect(screen.getAllByText("Dispute")).toHaveLength(1);
});

it("shows the other Players who disputes it, the proposal and the note", () => {
  render(
    <OpenDisputeCard
      raisedBy="Casey"
      raisedAt={new Date(DATE)}
      proposed="Casey & Drew beat Avery & Blake 11–9"
      note="We won this one"
      now={new Date(DATE)}
    />,
  );
  const card = screen.getByRole("region", { name: "Disputed" });
  expect(card).toHaveTextContent("Disputed");
  expect(card).toHaveTextContent("Casey says the right result is: Casey & Drew beat Avery & Blake 11–9");
  expect(card).toHaveTextContent("“We won this one”");
  expect(card).toHaveTextContent("Raised today at 1:00 PM. The Match keeps counting until the Dispute is settled.");
});
