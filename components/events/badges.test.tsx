/**
 * Badges next to names (#90): the Leaderboard and the Podium show each
 * Player's Badges beside their name, and nothing for a Player with none.
 * Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen, within } from "@testing-library/react";
import { LeaderboardTable } from "./LeaderboardTable";
import { Podium } from "./Podium";
import { type EventPlayer } from "@/lib/services/events";

const players: EventPlayer[] = [
  { id: "p-joel", displayName: "Joel", rating: 1100, wins: 3, losses: 0, rank: 1, tied: false, badges: ["Founders", "Most improved"] },
  { id: "p-paul", displayName: "Paul", rating: 1000, wins: 2, losses: 1, rank: 2, tied: false, badges: [] },
  { id: "p-stone", displayName: "Stone", rating: 950, wins: 0, losses: 3, rank: 3, tied: false },
];

const badgesOf = (name: string) =>
  within(screen.getByLabelText(`${name}'s Badges`)).getAllByRole("listitem").map((b) => b.textContent);

it("shows each Player's Badges next to their name on the Leaderboard", () => {
  render(<LeaderboardTable players={players} />);

  expect(badgesOf("Joel")).toEqual(["Founders", "Most improved"]);
  expect(screen.queryByLabelText("Paul's Badges")).not.toBeInTheDocument();
  expect(screen.queryByLabelText("Stone's Badges")).not.toBeInTheDocument();
});

it("shows them on the Podium too", () => {
  render(<Podium players={players} />);

  expect(badgesOf("Joel")).toEqual(["Founders", "Most improved"]);
  expect(screen.queryByLabelText("Paul's Badges")).not.toBeInTheDocument();
});
