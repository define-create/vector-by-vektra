/**
 * The ⓘ explanations a New Player meets (#105): Event, Roster, Projection,
 * Momentum, Expectation Gap and Honour each open a short, plain explanation in
 * the info sheet the Rating card uses. Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";

jest.mock("next/navigation", () => ({ useRouter: () => ({ refresh: jest.fn() }) }));
jest.mock("@/components/events/Podium", () => ({ Podium: () => null }));
jest.mock("@/components/events/LeaderboardTable", () => ({ LeaderboardTable: () => null }));
jest.mock("@/components/events/EventMatchList", () => ({ EventMatchList: () => null }));
jest.mock("@/components/matchups/HistoryCard", () => ({ __esModule: true, default: () => null }));
jest.mock("@/components/matchups/ShareButton", () => ({ __esModule: true, default: () => null }));

import EventsTab from "@/components/stats/EventsTab";
import EventSheet from "@/components/enter/match/EventSheet";
import RosterView from "@/components/enter/match/RosterView";
import MatchupsClient from "@/components/matchups/MatchupsClient";
import ProjectionCard from "@/components/matchups/ProjectionCard";
import { BadgesHeld } from "@/components/players/BadgesHeld";
import { NoMatchupYet } from "@/components/matchups/NoMatchupYet";

beforeEach(() => {
  global.fetch = jest.fn(async () => ({ ok: true, status: 200, json: async () => ({ events: [] }) })) as never;
});

/** Taps the ⓘ for a word and returns the sheet it opens. */
function explain(word: string) {
  fireEvent.click(screen.getAllByRole("button", { name: `About ${word}` })[0]);
  return screen.getByRole("dialog", { name: `About ${word}` });
}

it("Event, on Stats › Events", () => {
  render(<EventsTab initialTags={["Holiday Cup"]} lastEvent={null} hasPlayer />);

  expect(explain("Event")).toHaveTextContent(/named occasion of play.*Leaderboard and Podium/);
});

it("Event, on Enter's Event sheet", () => {
  const onClose = jest.fn();
  render(
    <EventSheet
      current={null}
      automatic={null}
      roster={[]}
      suggestions={[]}
      yourMatchesToday={0}
      onPick={jest.fn()}
      onSwitch={jest.fn()}
      onMoved={jest.fn()}
      onRosterChange={jest.fn()}
      onCurrentDeleted={jest.fn()}
      onClose={onClose}
    />,
  );

  // Escape closes only the explanation, not the Event sheet under it.
  explain("Event");
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("dialog", { name: "About Event" })).not.toBeInTheDocument();
  expect(onClose).not.toHaveBeenCalled();

  const sheet = explain("Event");
  expect(sheet).toHaveTextContent(/named occasion of play/);
  fireEvent.click(within(sheet).getByRole("button", { name: "Close" }));
  expect(screen.queryByRole("dialog", { name: "About Event" })).not.toBeInTheDocument();
  expect(screen.getByRole("dialog", { name: "Event" })).toBeInTheDocument(); // the Event sheet itself stays
});

it("Roster, on an Event's Roster", () => {
  render(
    <RosterView
      event="Holiday Cup"
      roster={[]}
      sources={[]}
      suggestions={[]}
      onChange={jest.fn()}
      backCloses={false}
      onBack={jest.fn()}
      onClose={jest.fn()}
    />,
  );

  expect(explain("Roster")).toHaveTextContent(/Players expected or playing at an Event.*offered first/);
});

it("Projection, on Matchup", () => {
  render(
    <MatchupsClient
      myPlayerId="me"
      recentOpponents={[]}
      initialPartner={null}
      initialOpp1={null}
      initialOpp2={null}
      canInvite
    />,
  );

  expect(explain("Projection")).toHaveTextContent(/expected outcome of a Match between two Teams/);
});

it("Projection, on Matchup before any Matches", () => {
  render(<NoMatchupYet on="tab" />);

  expect(explain("Projection")).toHaveTextContent(/expected outcome of a Match/);
});

it("Momentum and Expectation Gap, on the Projection card", () => {
  const p = (id: string) => ({ id, displayName: id });
  render(
    <ProjectionCard
      probability={0.6}
      moneyline={-150}
      ratingDiff={20}
      confidence={0.8}
      minConfidence={0.7}
      volatility="±5%"
      momentum={8}
      expectationGap={2}
      expectationGapLowSample={false}
      players={{ player1: p("Avery"), player2: p("Blake"), player3: p("Casey"), player4: p("Drew") }}
    />,
  );

  expect(explain("Momentum")).toHaveTextContent(/Which Team's Ratings have been rising or falling/);
  expect(explain("Expectation Gap")).toHaveTextContent(/beaten, or fallen short of, its expected results/);
});

it("Badge, on Your Badges", () => {
  render(
    <BadgesHeld
      badges={[{ givenId: "g-1", id: "honour_good_sport", kind: "honour", name: "Good Sport", description: null, clubName: "River Smashers", note: null, chosen: false }]}
    />,
  );

  expect(explain("Badge")).toHaveTextContent(/A Badge is a mark shown with a Player's name/);
  expect(explain("Badge")).toHaveTextContent(/An Honour is one an Admin gives.*can't measure/);
  expect(explain("Badge")).toHaveTextContent(/Some Honours have one holder in a Club at a time/);
  expect(explain("Badge")).toHaveTextContent(/Achievements.*coming later/);
  expect(explain("Badge")).toHaveTextContent(/at most two.*the two you choose/);
});
