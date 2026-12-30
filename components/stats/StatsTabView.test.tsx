/**
 * Stats for a new Player (#72): Match Stats shows labelled example numbers
 * instead of an empty chart. Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";

jest.mock("@/components/trajectory/RatingChart", () => ({ __esModule: true, default: () => <div>chart</div> }));
jest.mock("@/components/matchups/MatchupsClient", () => ({ __esModule: true, default: () => <div>matchups</div> }));
jest.mock("@/components/stats/EventsTab", () => ({
  __esModule: true,
  default: ({ hasPlayer }: { hasPlayer: boolean }) => <div>{hasPlayer ? "events" : "events, no Player"}</div>,
}));

import StatsTabView from "./StatsTabView";
import { buildDemoTrajectoryData } from "@/lib/services/demo-command-data";

const props = {
  myPlayerId: null,
  recentOpponents: [],
  initialPartner: null,
  initialOpp1: null,
  initialOpp2: null,
  canInvite: true,
  eventTags: [],
  lastEvent: null,
};

beforeEach(() => {
  global.fetch = jest.fn(() => new Promise(() => {})) as never;
});

it("shows a new Player labelled example numbers, without fetching their own", () => {
  const example = buildDemoTrajectoryData("Avery");
  render(<StatsTabView {...props} preview={example} />);

  expect(screen.getByText("Example")).toBeInTheDocument();
  expect(screen.getByText(`${example.record.wins}–${example.record.losses}`)).toBeInTheDocument();
  expect(global.fetch).not.toHaveBeenCalled();
});

it("shows everyone else their own numbers, unlabelled", () => {
  render(<StatsTabView {...props} myPlayerId="player-1" />);

  expect(screen.queryByText("Example")).not.toBeInTheDocument();
  expect(global.fetch).toHaveBeenCalledWith("/api/trajectory?horizon=10games");
});

describe("the tabs, as a segmented control (#118)", () => {
  it("shows Match Stats, Matchup and Events as tabs, opening on Match Stats", () => {
    render(<StatsTabView {...props} myPlayerId="player-1" preview={buildDemoTrajectoryData("Avery")} />);

    expect(screen.getByRole("tablist", { name: "Stats" })).toBeInTheDocument();
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Match Stats", "Matchup", "Events"]);
    expect(screen.getByRole("tab", { name: "Match Stats" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel", { name: "Match Stats" })).toHaveTextContent("Match Statistics");
  });

  it("opens on Matchup when the page was opened for a matchup", () => {
    render(<StatsTabView {...props} myPlayerId="player-1" initialTab="matchup" />);

    expect(screen.getByRole("tab", { name: "Matchup" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel", { name: "Matchup" })).toHaveTextContent("matchups");
  });

  it("shows each tab's content when it is picked, and marks it chosen", () => {
    render(<StatsTabView {...props} myPlayerId="player-1" />);

    fireEvent.click(screen.getByRole("tab", { name: "Events" }));
    expect(screen.getByRole("tab", { name: "Events" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Match Stats" })).toHaveAttribute("aria-selected", "false");
    expect(screen.getByRole("tabpanel", { name: "Events" })).toHaveTextContent("events");

    fireEvent.click(screen.getByRole("tab", { name: "Matchup" }));
    expect(screen.getByRole("tabpanel", { name: "Matchup" })).toHaveTextContent("matchups");
  });
});

describe("empty screens lead somewhere (#104)", () => {
  const openTab = (name: string) => fireEvent.click(screen.getByRole("tab", { name }));

  it("Matchup with no Matches yet has a Record a Match button", () => {
    render(<StatsTabView {...props} />);
    openTab("Matchup");

    expect(screen.getByText("No Matches yet. Enter a Match first.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Record a Match" })).toHaveAttribute("href", "/enter");
  });

  it("an Account with no Player gets the get-your-history link on Matchup, and Events knows", () => {
    render(<StatsTabView {...props} />);

    openTab("Matchup");
    expect(screen.getByRole("link", { name: "Already played here? Get your history" })).toHaveAttribute("href", "/setup");

    openTab("Events");
    expect(screen.getByText("events, no Player")).toBeInTheDocument();
  });

  it("a Player's Events tab is told they have a Player", () => {
    render(<StatsTabView {...props} myPlayerId="player-1" />);
    openTab("Events");

    expect(screen.getByText("events")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Record a Match" })).not.toBeInTheDocument();
  });
});
