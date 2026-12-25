/**
 * A new Player's Home (#71): the Club's real Leaderboard and recent Matches,
 * an obvious next step, and their own cards labelled "Example". Every name is
 * made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen, within } from "@testing-library/react";

jest.mock("@/lib/db", () => ({ prisma: {} }));
jest.mock("@/lib/services/command", () => ({ getCommandData: jest.fn() }));
jest.mock("@/lib/services/disputes", () => ({ disputedMatchIds: jest.fn() }));
jest.mock("next/navigation", () => ({ useRouter: () => ({ push: jest.fn() }), useSearchParams: () => new URLSearchParams() }));

import { ClubSnapshot } from "./ClubSnapshot";
import { FirstMatchPrompt } from "./FirstMatchPrompt";
import RatingCard from "@/app/(tabs)/command/RatingCard";
import DriversGrid from "@/app/(tabs)/command/DriversGrid";
import MatchHistorySection from "@/app/(tabs)/command/MatchHistorySection";
import { getCommandData } from "@/lib/services/command";
import { buildDemoCommandData } from "@/lib/services/demo-command-data";

const leaderboard = [
  { id: "a", displayName: "Morgan", rating: 1120, wins: 6, losses: 1, rank: 1, tied: false },
  { id: "b", displayName: "Drew", rating: 1080, wins: 5, losses: 2, rank: 2, tied: false },
];

describe("the Club on a new Player's Home", () => {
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

  it("says so when the Club has no Matches yet", () => {
    render(<ClubSnapshot clubName="Founders Club" home={{ latestEvent: null, recentMatches: [] }} />);
    expect(screen.getByText(/no matches in the club yet/i)).toBeInTheDocument();
  });
});

describe("the next step", () => {
  it("offers \"Record your first Match\" to a Player with no Matches, opening Enter", () => {
    render(<FirstMatchPrompt matchCount={0} hasPlayer />);
    expect(screen.getByRole("link", { name: "Record your first Match" })).toHaveAttribute("href", "/enter");
  });

  it("offers \"Record a Match\" once some Matches count", () => {
    render(<FirstMatchPrompt matchCount={2} hasPlayer />);
    expect(screen.getByRole("link", { name: "Record a Match" })).toHaveAttribute("href", "/enter");
  });

  it("shows an Account with no Player how to get their history, which needs an Invite (#70)", () => {
    render(<FirstMatchPrompt matchCount={0} hasPlayer={false} />);
    expect(screen.getByRole("link", { name: "Record your first Match" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Already played here? Get your history" })).toHaveAttribute("href", "/setup");
  });
});

describe("a new Player's own cards", () => {
  const example = buildDemoCommandData("Avery");

  it.each([
    ["Rating", RatingCard],
    ["Key Drivers", DriversGrid],
    ["Match history", MatchHistorySection],
  ] as const)("labels %s \"Example\" when it shows example data", async (_name, Card) => {
    render(await Card({ userId: "user-1", previewOverride: example }));
    expect(screen.getByText("Example")).toBeInTheDocument();
  });

  it("doesn't label real data", async () => {
    jest.mocked(getCommandData).mockResolvedValue(example);
    render(await RatingCard({ userId: "user-1" }));
    expect(screen.queryByText("Example")).not.toBeInTheDocument();
  });
});
