/**
 * The public demo (#74): its Home and Leaderboards, made from the invented
 * Club. Every screen says "Demo" and offers nothing that writes.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen, within } from "@testing-library/react";

// Any read from the database fails the test.
jest.mock("@/lib/db", () => ({
  prisma: new Proxy({}, { get: () => { throw new Error("The demo must never read the database."); } }),
}));
jest.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
jest.mock("next/navigation", () => ({ useRouter: () => ({ push: jest.fn() }), useSearchParams: () => new URLSearchParams() }));

import { DemoHome } from "./DemoHome";
import { DemoLeaderboards } from "./DemoLeaderboards";
import { loadDemoHome, loadDemoLeaderboards } from "@/lib/demo/screens";

const NOW = new Date("2026-12-25T12:00:00Z");

/** Nothing on the screen can write: no forms, no fields, and only links within the demo or out to sign in. */
function expectNothingThatWrites(container: HTMLElement) {
  expect(container.querySelector("form")).toBeNull();
  expect(screen.queryAllByRole("textbox")).toHaveLength(0);
  for (const link of screen.getAllByRole("link")) {
    expect(link.getAttribute("href")).toMatch(/^\/(demo(\/|\?|$)|sign-in$)/);
  }
  // The only buttons open and close the sheets that explain a number.
  for (const button of screen.queryAllByRole("button")) {
    expect(button).toHaveAccessibleName(/^(About .+|Close)$/);
  }
}

describe("the demo's Home", () => {
  it("is labelled Demo and says nothing is saved", async () => {
    render(<DemoHome {...await loadDemoHome(NOW)} />);
    expect(screen.getAllByText("Demo").length).toBeGreaterThan(0);
    expect(screen.getByText(/nothing you do here is saved/i)).toBeInTheDocument();
  });

  it("shows the invented Club and one invented Player's Rating and Matches", async () => {
    render(<DemoHome {...await loadDemoHome(NOW)} />);
    expect(screen.getAllByText("Maple Court Club").length).toBeGreaterThan(0);
    expect(screen.getByText(/looking around as Rowan Pike/i)).toBeInTheDocument();
    expect(screen.getByRole("region", { name: /leaderboard/i })).toBeInTheDocument();
    expect(screen.getAllByText("Rating").length).toBeGreaterThan(0);
    expect(screen.getByText("Recent Performance")).toBeInTheDocument();
  });

  it("offers nothing that writes", async () => {
    const { container } = render(<DemoHome {...await loadDemoHome(NOW)} />);
    expectNothingThatWrites(container);
  });

  it("dates its Matches recently, whenever it's opened", async () => {
    const home = await loadDemoHome(NOW);
    const latest = new Date(home.data.recentMatchHistory[0]!.matchDate);
    expect(latest.getTime()).toBeLessThanOrEqual(NOW.getTime());
    expect(NOW.getTime() - latest.getTime()).toBeLessThan(7 * 24 * 60 * 60 * 1000);
  });
});

describe("the demo's Leaderboards", () => {
  it("lists the Events and shows the latest one's Podium and Leaderboard", async () => {
    render(<DemoLeaderboards {...await loadDemoLeaderboards(NOW)} />);
    expect(screen.getAllByText("Demo").length).toBeGreaterThan(0);
    const events = screen.getByRole("navigation", { name: /events/i });
    expect(within(events).getAllByRole("link").map((l) => l.textContent)).toEqual([
      "Club Championship",
      "Club Classic",
      "Doubles Cup",
      "Spring Shootout",
      "Ladder Night",
    ]);
    expect(within(events).getByRole("link", { name: "Club Championship" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByText("Leaderboard")).toBeInTheDocument();
    expect(screen.getByText("Gold")).toBeInTheDocument();
  });

  it("shows the Event asked for", async () => {
    render(<DemoLeaderboards {...await loadDemoLeaderboards(NOW, "Doubles Cup")} />);
    expect(screen.getByRole("link", { name: "Doubles Cup" })).toHaveAttribute("aria-current", "page");
  });

  it("offers nothing that writes", async () => {
    const { container } = render(<DemoLeaderboards {...await loadDemoLeaderboards(NOW)} />);
    expectNothingThatWrites(container);
  });
});
