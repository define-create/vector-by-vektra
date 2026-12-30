/**
 * Home's Your Rating card (#139): the Club average tag, the Big number, the change over the last 10
 * Matches and the Trajectory, with one ⓘ. Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { fireEvent, render, screen, within } from "@testing-library/react";

jest.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
jest.mock("@/lib/db", () => ({ prisma: {} }));

import { RatingCardView } from "./RatingCard";
import { buildDemoCommandData } from "@/lib/services/demo-command-data";
import type { CommandData } from "@/lib/services/command";

const demo = buildDemoCommandData("Sam Rivera");

/** A Player rated `rating` in a Club whose average is 1000, with Ratings after each Match. */
function withRating(rating: number, history: number[] = demo.ratingHistory.map((h) => h.rating)): CommandData {
  return {
    ...demo,
    rating,
    communityStats: { avg: 1000, min: 880, max: 1240 },
    ratingHistory: history.map((r, i) => ({ date: `2026-12-${String(i + 1).padStart(2, "0")}T12:00:00Z`, rating: r, outcome: "win" })),
  };
}

// The Club's average is 1000. The tag says how far above or below it, with no Near.
it.each([
  [1023, "+23 Above Club average", "bg-action/14"],
  [988, "\u221212 Below Club average", "bg-raised"],
  [1031, "+31 Above Club average", "bg-action/14"],
  [1001, "+1 Above Club average", "bg-action/14"],
  [1000.4, "Level with Club average", "bg-raised"],
  [999.6, "Level with Club average", "bg-raised"],
  [1000.5, "+1 Above Club average", "bg-action/14"],
  // The gap is rounded as a distance, so half a point either way counts the same.
  [999.5, "\u22121 Below Club average", "bg-raised"],
  [998.5, "\u22122 Below Club average", "bg-raised"],
])("a Rating of %d is tagged %s", (rating, words, tone) => {
  render(<RatingCardView data={withRating(rating)} />);
  expect(screen.getByText(words)).toHaveClass(tone);
  expect(screen.queryByText(/Near/)).toBeNull();
});

it("shows Your Rating, the Big number and no word of a community", () => {
  const { container } = render(<RatingCardView data={withRating(1083)} />);
  expect(screen.getByText("Your Rating")).toBeInTheDocument();
  expect(screen.getByText("1083")).toBeInTheDocument();
  expect(container.textContent).not.toMatch(/community/i);
});

it("shows the change over the last 10 Matches in the win colour when it rose", () => {
  // 12 Ratings: the change over the last 10 Matches is the newest less the 11th newest.
  render(<RatingCardView data={withRating(1060, [990, 1000, 1010, 1004, 1020, 1030, 1026, 1040, 1046, 1050, 1055, 1060])} />);
  const change = screen.getByText("+60");
  expect(change).toHaveClass("text-win");
  expect(screen.getByText("last 10 Matches")).toBeInTheDocument();
});

it("shows a fall over the last 10 Matches in the loss colour", () => {
  render(<RatingCardView data={withRating(980, [1000, 990, 995, 980])} />);
  expect(screen.getByText("−20")).toHaveClass("text-loss");
});

it("draws the Trajectory, and leaves it and the change out before a second Match", () => {
  const { unmount } = render(<RatingCardView data={withRating(1083)} />);
  expect(screen.getByRole("img", { name: /Rating over time/ })).toBeInTheDocument();
  unmount();

  render(<RatingCardView data={withRating(1004, [1004])} />);
  expect(screen.queryByRole("img", { name: /Rating over time/ })).toBeNull();
  expect(screen.queryByText("last 10 Matches")).toBeNull();
});

it("marks each of the last 15 Matches on the Trajectory: green for a win, red for a loss, the newest larger", () => {
  // 20 Matches, every third a loss; the Trajectory shows the last 15, the newest a loss.
  const ratingHistory = Array.from({ length: 20 }, (_, i) => ({
    date: `2026-12-${String(i + 1).padStart(2, "0")}T12:00:00Z`,
    rating: 1000 + i * 3,
    outcome: (i % 3 === 1 ? "loss" : "win") as "win" | "loss",
  }));
  render(<RatingCardView data={{ ...withRating(1057), ratingHistory }} />);
  const trajectory = screen.getByRole("img", { name: /Rating over time/ });
  const wins = trajectory.querySelectorAll(".bg-win");
  const losses = trajectory.querySelectorAll(".bg-loss");
  // Matches 6 to 20 (i = 5..19): losses at i = 7, 10, 13, 16, 19.
  expect(wins).toHaveLength(10);
  expect(losses).toHaveLength(5);
  const newest = losses[losses.length - 1]!;
  expect(newest).toHaveClass("size-3");
  expect(wins[0]).toHaveClass("size-2");
  // The line is grey, not the green it was in #139, and there's no fill beneath it.
  expect(trajectory.querySelector("linearGradient")).toBeNull();
});

it("has no tag while the Club has too few Players for an average", () => {
  render(<RatingCardView data={{ ...withRating(1083), communityStats: null }} />);
  expect(screen.queryByText(/Club average/)).toBeNull();
});

it("has one ⓘ, which explains the Rating in a sheet", () => {
  render(<RatingCardView data={withRating(1083)} />);
  const buttons = screen.getAllByRole("button");
  expect(buttons).toHaveLength(1);
  fireEvent.click(buttons[0]!);
  const sheet = screen.getByRole("dialog", { name: "About Rating" });
  expect(within(sheet).getByText(/Your Rating estimates how strongly you play, from every Match you've played\. Everyone starts at 1000\. Beating stronger Players raises it more, and losing to weaker ones lowers it more\./)).toBeInTheDocument();
  expect(within(sheet).getByText("One Rating across all your Clubs.")).toBeInTheDocument();
});
