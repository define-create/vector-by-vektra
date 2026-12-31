/**
 * A New Player's Home (#95): before the first Match, one button and what's to
 * come; with 1 to 4 Matches, their progress to a Rating and their last Event.
 * Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen, within } from "@testing-library/react";

jest.mock("@/lib/db", () => ({ prisma: {} }));
import { NewPlayerHome } from "./NewPlayerHome";
import { type NewPlayerState } from "@/lib/services/preview-mode";
import { NEW_PLAYER_MATCHES } from "@/lib/new-player";
import type { LastEvent } from "@/lib/services/club-home";

const state = (matchCount: number, hasPlayer = true): NewPlayerState => ({
  isNew: true,
  hasPlayer,
  playerId: hasPlayer ? "riley" : null,
  matchCount,
  matchesToRating: NEW_PLAYER_MATCHES - matchCount,
  displayName: hasPlayer ? "Riley" : null,
});

const holidayCup: LastEvent = {
  name: "Holiday Cup",
  date: "2026-12-20T23:00:00.000Z",
  matchesPlayed: 2,
  leaderboard: [
    { id: "riley", displayName: "Riley", rating: 1010, wins: 2, losses: 0, rank: 1, tied: false },
    { id: "sam", displayName: "Sam", rating: 1000, wins: 1, losses: 1, rank: 2, tied: true },
    { id: "jo", displayName: "Jo", rating: 995, wins: 1, losses: 1, rank: 2, tied: true },
  ],
};

describe("before the first Match", () => {
  it("has one button, to Enter, and what the first Matches give", () => {
    render(<NewPlayerHome name="Riley" state={state(0)} lastEvent={null} />);

    expect(screen.getByRole("heading", { name: "Welcome, Riley" })).toBeInTheDocument();
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Record your first Match" })).toHaveAttribute("href", "/enter");

    const steps = within(screen.getByRole("region", { name: "What you'll get" })).getAllByRole("listitem");
    // Each milestone is its icon, its title and its line: no numbered circles (#142).
    expect(steps.map((s) => s.textContent)).toEqual([
      "Your first MatchStarts your Match history and puts you on your Club's Leaderboard.",
      "5 MatchesUnlocks your Rating, your Form, and what's driving them.",
      "A day of playBuilds the Event's Leaderboard and Podium, for everyone to see.",
    ]);
    expect(screen.getByText("Record a Match you just played. Vector does the rest.")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });

  it("shows an Account with no Player a row to get their history, opening Set up (#70, #142)", () => {
    render(<NewPlayerHome name={null} state={state(0, false)} lastEvent={null} />);
    expect(screen.getByRole("heading", { name: "Welcome" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Played here before? Get the Matches already recorded for you" })).toHaveAttribute(
      "href",
      "/setup",
    );
  });

  it("doesn't offer that row to a Player: Set up would only send them back", () => {
    render(<NewPlayerHome name="Riley" state={state(0)} lastEvent={null} />);
    expect(screen.queryByRole("link", { name: /played here before/i })).not.toBeInTheDocument();
  });
});

describe("with 1 to 4 Matches", () => {
  it("shows the progress to a Rating", () => {
    render(<NewPlayerHome name="Riley" state={state(2)} lastEvent={null} />);

    expect(screen.getByRole("link", { name: "Record a Match" })).toHaveAttribute("href", "/enter");
    const progress = screen.getByRole("region", { name: "Your Rating" });
    expect(within(progress).getByText("2 of 5 Matches")).toBeInTheDocument();
    expect(within(progress).getByRole("progressbar")).toHaveAttribute("aria-valuenow", "2");
    expect(progress).toHaveTextContent("3 more Matches to your Rating");
    expect(screen.queryByRole("region", { name: "What you'll get" })).not.toBeInTheDocument();
  });

  it("says Match, not Matches, with one left", () => {
    render(<NewPlayerHome name="Riley" state={state(4)} lastEvent={null} />);
    expect(screen.getByRole("region", { name: "Your Rating" })).toHaveTextContent("1 more Match to your Rating");
  });

  it("shows the last Event they played in, with its Leaderboard", () => {
    render(<NewPlayerHome name="Riley" state={state(2)} lastEvent={holidayCup} />);

    const event = screen.getByRole("region", { name: "Your last Event" });
    expect(within(event).getByText("Holiday Cup · Dec 20 · you played 2 Matches")).toBeInTheDocument();
    expect(within(event).getAllByText(/^(Riley|Sam|Jo)$/).map((e) => e.textContent)).toEqual(["Riley", "Sam", "Jo"]);
    // Its own label is the only one: the Leaderboard's isn't repeated under it (#142).
    expect(within(event).queryByText("Leaderboard")).not.toBeInTheDocument();
  });

  it("opens the Event from See it, in Stats › Events (#142)", () => {
    render(<NewPlayerHome name="Riley" state={state(2)} lastEvent={holidayCup} />);
    const event = screen.getByRole("region", { name: "Your last Event" });
    expect(within(event).getByRole("link", { name: "See it" })).toHaveAttribute("href", "/stats?tab=events");
  });

  it("says Match, not Matches, for one played in the Event", () => {
    render(<NewPlayerHome name="Riley" state={state(2)} lastEvent={{ ...holidayCup, matchesPlayed: 1 }} />);
    expect(screen.getByText("Holiday Cup · Dec 20 · you played 1 Match")).toBeInTheDocument();
  });

  it("puts their Matches between the progress and the last Event", () => {
    render(<NewPlayerHome name="Riley" state={state(2)} lastEvent={holidayCup} matches={<p>Their Matches</p>} />);
    const progress = screen.getByRole("region", { name: "Your Rating" });
    const matches = screen.getByText("Their Matches");
    const event = screen.getByRole("region", { name: "Your last Event" });
    expect(progress.compareDocumentPosition(matches) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(matches.compareDocumentPosition(event) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("has no Event card when they've played in no Event", () => {
    render(<NewPlayerHome name="Riley" state={state(1)} lastEvent={null} />);
    expect(screen.queryByRole("region", { name: "Your last Event" })).not.toBeInTheDocument();
  });
});

it("never shows examples", () => {
  const { unmount } = render(<NewPlayerHome name="Riley" state={state(0)} lastEvent={null} />);
  expect(screen.queryByText(/example/i)).not.toBeInTheDocument();
  unmount();
  render(<NewPlayerHome name="Riley" state={state(3)} lastEvent={holidayCup} />);
  expect(screen.queryByText(/example/i)).not.toBeInTheDocument();
});
