/**
 * Stats for a new Player (#72): Match Stats shows labelled example numbers
 * instead of an empty chart. Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen } from "@testing-library/react";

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
