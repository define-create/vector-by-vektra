/**
 * The page a shared Podium's link opens (#106): the snapshot, and nothing
 * else from the Club. Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen } from "@testing-library/react";
import { SharedPodium } from "./SharedPodium";
import { type PodiumSnapshot } from "@/lib/services/podium-share";

const SNAPSHOT: PodiumSnapshot = {
  event: "Sunday Social",
  club: "Harbour Picklers",
  date: "2026-12-21",
  players: 6,
  matches: 12,
  podium: [
    { rank: 1, displayName: "Jo Park", wins: 5, losses: 0 },
    { rank: 2, displayName: "Riley Chen", wins: 4, losses: 1 },
    { rank: 3, displayName: "Lee Ortiz", wins: 3, losses: 2 },
    { rank: 3, displayName: "Kit Moss", wins: 3, losses: 2 },
  ],
  sharedBy: "Riley Chen",
  sharedOn: "2026-12-22",
};

it("shows the Event, its date, its Club and how many played", () => {
  render(<SharedPodium snapshot={SNAPSHOT} />);

  expect(screen.getByRole("heading", { name: "Sunday Social" })).toBeInTheDocument();
  expect(screen.getByText("Dec 21, 2026 · Harbour Picklers · 6 Players, 12 Matches")).toBeInTheDocument();
});

it("shows the Podium as it was shared, ties on one step", () => {
  render(<SharedPodium snapshot={SNAPSHOT} />);

  expect(screen.getByText("Gold")).toBeInTheDocument();
  expect(screen.getByText("Jo Park")).toBeInTheDocument();
  expect(screen.getByText("5W – 0L")).toBeInTheDocument();
  const bronze = screen.getByText("Bronze").closest(".flex-1") as HTMLElement;
  expect(bronze).toHaveTextContent("Lee Ortiz");
  expect(bronze).toHaveTextContent("Kit Moss");
});

it("says who shared it and when", () => {
  render(<SharedPodium snapshot={SNAPSHOT} />);

  expect(screen.getByText("Shared by Riley Chen. Results as of Dec 22, 2026.")).toBeInTheDocument();
});

it("invites the reader to join, or to sign in", () => {
  render(<SharedPodium snapshot={SNAPSHOT} />);

  expect(screen.getByRole("link", { name: "Keep your own Club's results — join Vector" })).toHaveAttribute("href", "/start");
  expect(screen.getByRole("link", { name: "Sign in →" })).toHaveAttribute("href", "/sign-in");
});

it("shows nothing else from the Club: no Leaderboard, no Ratings, no Matches", () => {
  render(<SharedPodium snapshot={SNAPSHOT} />);

  expect(screen.queryByText(/Leaderboard/i)).not.toBeInTheDocument();
  expect(screen.queryByText(/Rating/i)).not.toBeInTheDocument();
  expect(screen.queryByText(/Recent Matches/i)).not.toBeInTheDocument();
});

it("leaves out the Club when it has no name", () => {
  render(<SharedPodium snapshot={{ ...SNAPSHOT, club: null }} />);

  expect(screen.getByText("Dec 21, 2026 · 6 Players, 12 Matches")).toBeInTheDocument();
});
