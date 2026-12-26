/**
 * Badges next to names (#90, #108): the Leaderboard and the Podium show each
 * Player's first two Badges beside their name as icons, each named for its
 * Badge, with a count of the rest, and nothing for a Player with none.
 * Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen, within } from "@testing-library/react";
import { LeaderboardTable } from "./LeaderboardTable";
import { Podium } from "./Podium";
import { type EventPlayer } from "@/lib/services/events";

const founders = { id: "honour_founders", kind: "honour", name: "Founders", description: "Here from the start." } as const;
const champion = { id: "honour_club_champion", kind: "honour", name: "Club Champion", description: "Won the Club's own championship." } as const;
const sport = { id: "honour_good_sport", kind: "honour", name: "Good Sport", description: null } as const;
const tenWins = { id: "achievement_ten_wins", kind: "achievement", name: "Ten Wins", description: null } as const;

const players: EventPlayer[] = [
  { id: "p-joel", displayName: "Joel", rating: 1100, wins: 3, losses: 0, rank: 1, tied: false, badges: [founders, champion, sport, tenWins] },
  { id: "p-paul", displayName: "Paul", rating: 1000, wins: 2, losses: 1, rank: 2, tied: false, badges: [] },
  { id: "p-stone", displayName: "Stone", rating: 950, wins: 0, losses: 3, rank: 3, tied: false },
  { id: "p-ava", displayName: "Ava", rating: 940, wins: 0, losses: 3, rank: 4, tied: false, badges: [sport, tenWins] },
];

const badges = (name: string) => within(screen.getByLabelText(`${name}'s Badges`));
const iconsOf = (name: string) => badges(name).getAllByRole("img").map((icon) => icon.getAttribute("aria-label"));

it("shows each Player's first two Badges as icons next to their name on the Leaderboard", () => {
  render(<LeaderboardTable players={players} />);

  expect(iconsOf("Joel")).toEqual(["Founders", "Club Champion"]);
  expect(screen.queryByText("Founders")).not.toBeInTheDocument();
  expect(screen.queryByLabelText("Paul's Badges")).not.toBeInTheDocument();
  expect(screen.queryByLabelText("Stone's Badges")).not.toBeInTheDocument();
});

it("counts the Badges that don't fit, and shows no count when they all fit", () => {
  render(<LeaderboardTable players={players} />);

  expect(badges("Joel").getByText("+2")).toBeVisible();
  expect(badges("Joel").getByText("2 more Badges")).toBeInTheDocument();
  expect(iconsOf("Ava")).toEqual(["Good Sport", "Ten Wins"]);
  expect(badges("Ava").queryByText(/^\+/)).not.toBeInTheDocument();
});

it("names each icon when you point at it", () => {
  render(<LeaderboardTable players={players} />);

  expect(badges("Joel").getByRole("img", { name: "Club Champion" }).closest("[title]")).toHaveAttribute("title", "Club Champion");
});

it("still shows a Badge that has no drawing yet", () => {
  const mystery = { id: "honour_not_drawn_yet", kind: "honour", name: "Mystery", description: null } as const;
  render(<LeaderboardTable players={[{ ...players[1], badges: [mystery] }]} />);

  expect(iconsOf("Paul")).toEqual(["Mystery"]);
});

it("shows them on the Podium too", () => {
  render(<Podium players={players} />);

  expect(iconsOf("Joel")).toEqual(["Founders", "Club Champion"]);
  expect(badges("Joel").getByText("+2")).toBeInTheDocument();
  expect(screen.queryByLabelText("Paul's Badges")).not.toBeInTheDocument();
});
