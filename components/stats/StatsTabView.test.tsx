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
jest.mock("@/components/stats/EventsTab", () => ({ __esModule: true, default: () => <div>events</div> }));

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

describe("empty screens lead somewhere (#104)", () => {
  const openTab = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

  it("Matchup with no Matches yet has a Record a Match button", () => {
    render(<StatsTabView {...props} />);
    openTab("Matchup");

    expect(screen.getByText("No matches yet. Enter a match first.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Record a Match" })).toHaveAttribute("href", "/enter");
  });

  it("an Account with no Player gets the get-your-history link on Matchup and Events", () => {
    render(<StatsTabView {...props} />);

    openTab("Matchup");
    expect(screen.getByRole("link", { name: "Already played here? Get your history" })).toHaveAttribute("href", "/setup");

    openTab("Events");
    expect(screen.getByText("events")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Already played here? Get your history" })).toHaveAttribute("href", "/setup");
  });

  it("a Player sees neither on Events", () => {
    render(<StatsTabView {...props} myPlayerId="player-1" />);
    openTab("Events");

    expect(screen.queryByRole("link", { name: "Already played here? Get your history" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Record a Match" })).not.toBeInTheDocument();
  });
});
