/**
 * Badges next to names (#90, #108): the Leaderboard shows each
 * Player's first two Badges beside their name as icons, each named for its
 * Badge, with a count of the rest, and nothing for a Player with none.
 * Tapping them opens the Player's Badges sheet with every Badge they show
 * (#109). The Podium shows none: the Leaderboard below it does. Every name
 * is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { LeaderboardTable } from "./LeaderboardTable";
import { Podium } from "./Podium";
import { type EventPlayer } from "@/lib/services/events";

const founders = { id: "honour_founders", kind: "honour", name: "Founders", description: "Here from the start.", clubName: null } as const;
const champion = { id: "honour_club_champion", kind: "honour", name: "Club Champion", description: "Won the Club's own championship.", clubName: "Harbour Paddlers" } as const;
const sport = { id: "honour_good_sport", kind: "honour", name: "Good Sport", description: null, clubName: "Harbour Paddlers" } as const;
const tenWins = { id: "achievement_ten_wins", kind: "achievement", name: "Ten Wins", description: null, clubName: null } as const;

const players: EventPlayer[] = [
  { id: "p-joel", displayName: "Joel", rating: 1100, wins: 3, losses: 0, rank: 1, tied: false, badges: [founders, champion, sport, tenWins] },
  { id: "p-paul", displayName: "Paul", rating: 1000, wins: 2, losses: 1, rank: 2, tied: false, badges: [] },
  { id: "p-stone", displayName: "Stone", rating: 950, wins: 0, losses: 3, rank: 3, tied: false },
  { id: "p-ava", displayName: "Ava", rating: 940, wins: 0, losses: 3, rank: 4, tied: false, badges: [sport, tenWins] },
];

const badges = (name: string) => within(screen.getByRole("button", { name: `${name}'s Badges` }));
const iconsOf = (name: string) => badges(name).getAllByRole("img").map((icon) => icon.getAttribute("aria-label"));

it("shows each Player's first two Badges as icons next to their name on the Leaderboard", () => {
  render(<LeaderboardTable players={players} />);

  expect(iconsOf("Joel")).toEqual(["Founders", "Club Champion"]);
  expect(screen.queryByText("Founders")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Paul's Badges" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Stone's Badges" })).not.toBeInTheDocument();
});

it("counts the Badges that don't fit, out loud too, and shows no count when they all fit", () => {
  render(<LeaderboardTable players={players} />);

  const more = badges("Joel").getByText("+2");
  expect(more).toBeVisible();
  // After the Badges in Caption zinc-400, not on a corner pill (#121).
  expect(more.getAttribute("class")!.split(/\s+/)).toEqual(expect.arrayContaining(["text-caption", "text-meta"]));
  expect(more.getAttribute("class")).not.toMatch(/\babsolute\b/);
  const icons = badges("Joel").getAllByRole("img");
  expect(Boolean(icons.at(-1)!.compareDocumentPosition(more) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
  expect(screen.getByRole("button", { name: "Joel's Badges" })).toHaveAccessibleDescription("Founders, Club Champion and 2 more Badges");
  expect(screen.getByRole("button", { name: "Ava's Badges" })).toHaveAccessibleDescription("Good Sport, Ten Wins");
  expect(iconsOf("Ava")).toEqual(["Good Sport", "Ten Wins"]);
  expect(badges("Ava").queryByText(/^\+/)).not.toBeInTheDocument();
});

it("names each icon, and says what it means, when you point at it", () => {
  render(<LeaderboardTable players={players} />);

  const pointedAt = (badge: string) => badges("Joel").getByRole("img", { name: badge }).closest("[title]");
  expect(pointedAt("Club Champion")).toHaveAttribute("title", "Club Champion: Won the Club's own championship.");
  render(<LeaderboardTable players={[{ ...players[1], badges: [sport] }]} />);
  expect(badges("Paul").getByRole("img", { name: "Good Sport" }).closest("[title]")).toHaveAttribute("title", "Good Sport");
});

it("draws a Badge that has no drawing yet as a star", () => {
  const mystery = { id: "honour_not_drawn_yet", kind: "honour", name: "Mystery", description: null, clubName: null } as const;
  const star = "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z";
  render(<LeaderboardTable players={[{ ...players[1], badges: [mystery, champion] }]} />);

  const drawingOf = (badge: string) => badges("Paul").getByRole("img", { name: badge }).querySelector("path")?.getAttribute("d");
  expect(drawingOf("Mystery")).toBe(star);
  expect(drawingOf("Club Champion")).not.toBe(star);
});

it("leaves them off the Podium: the Leaderboard below shows them", () => {
  render(<Podium players={players} />);

  expect(screen.getByText("Joel")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Badges$/ })).not.toBeInTheDocument();
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
});

/** Each row of the open sheet, as text: name, kind and Club, meaning. */
const rowsOf = (sheet: HTMLElement) => within(sheet).getAllByRole("listitem").map((row) => row.textContent);

it("opens every Badge a Player shows, with its kind, Club and meaning, when you tap their icons", () => {
  render(<LeaderboardTable players={players} />);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Joel's Badges" }));

  const sheet = screen.getByRole("dialog", { name: "Joel's Badges" });
  expect(within(sheet).getAllByRole("img").map((icon) => icon.getAttribute("aria-label"))).toEqual([
    "Founders", "Club Champion", "Good Sport", "Ten Wins",
  ]);
  expect(rowsOf(sheet)).toEqual([
    "FoundersHonour · Every ClubHere from the start.",
    "Club ChampionHonour · Harbour PaddlersWon the Club's own championship.",
    "Good SportHonour · Harbour Paddlers",
    "Ten WinsAchievement",
  ]);
});

it("closes the sheet on Escape, and only the sheet", () => {
  const underneath = jest.fn();
  window.addEventListener("keydown", underneath);
  render(<LeaderboardTable players={players} />);
  fireEvent.click(screen.getByRole("button", { name: "Ava's Badges" }));
  expect(screen.getByRole("dialog", { name: "Ava's Badges" })).toBeInTheDocument();

  fireEvent.keyDown(window, { key: "Escape" });

  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(underneath).not.toHaveBeenCalled();
  window.removeEventListener("keydown", underneath);
});

it("closes the sheet with its close button", () => {
  render(<LeaderboardTable players={players} />);
  fireEvent.click(screen.getByRole("button", { name: "Ava's Badges" }));

  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Close" }));

  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
