/**
 * The Club at a glance, as the Demo's Home shows it (#71, #74). Every name is
 * made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen, within } from "@testing-library/react";
import { ClubSnapshot } from "./ClubSnapshot";

const leaderboard = [
  { id: "a", displayName: "Morgan", rating: 1120, wins: 6, losses: 1, rank: 1, tied: false },
  { id: "b", displayName: "Drew", rating: 1080, wins: 5, losses: 2, rank: 2, tied: false },
];

describe("the Club at a glance", () => {
  it("shows the latest Event's Leaderboard and the Club's recent Matches", () => {
    render(
      <ClubSnapshot
        clubName="Founders Club"
        home={{
          latestEvent: { name: "Tuesday Ladder", date: "2026-12-20T23:00:00.000Z", leaderboard },
          recentMatches: [
            { id: "m1", matchDate: "2026-12-20T23:00:00.000Z", winners: ["Morgan", "Drew"], losers: ["Riley", "Casey"], score: "11–7" },
          ],
        }}
      />,
    );

    expect(screen.getByText("Founders Club")).toBeInTheDocument();
    expect(screen.getByText(/Tuesday Ladder/)).toBeInTheDocument();
    const board = screen.getByRole("region", { name: /leaderboard/i });
    expect(within(board).getAllByText(/Morgan|Drew/).map((e) => e.textContent)).toEqual(["Morgan", "Drew"]);
    const recent = screen.getByRole("region", { name: /recent matches/i });
    expect(within(recent).getByText("Morgan & Drew")).toBeInTheDocument();
    expect(within(recent).getByText("Riley & Casey")).toBeInTheDocument();
    expect(within(recent).getByText("11–7")).toBeInTheDocument();
    // Real data: never labelled as an example
    expect(screen.queryByText("Example")).not.toBeInTheDocument();
  });

  it("says what will appear when the Club has no Matches yet", () => {
    render(<ClubSnapshot clubName="Founders Club" home={{ latestEvent: null, recentMatches: [] }} />);
    expect(screen.getByText("The Club's Matches appear here once one is recorded.")).toBeInTheDocument();
  });
});
