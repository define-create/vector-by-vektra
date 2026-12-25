/**
 * The public demo (#74, #75): its Home, Leaderboards, Match Statistics and
 * Matchup Projection, made from the invented Club. Every screen says "Demo"
 * and offers nothing that writes.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";

// Any read from the database fails the test.
jest.mock("@/lib/db", () => ({
  prisma: new Proxy({}, { get: () => { throw new Error("The demo must never read the database."); } }),
}));
jest.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
jest.mock("next/navigation", () => ({ useRouter: () => ({ push: jest.fn() }), useSearchParams: () => new URLSearchParams() }));

import { DemoHome } from "./DemoHome";
import { DemoLeaderboards } from "./DemoLeaderboards";
import { DemoStats } from "./DemoStats";
import { DemoMatchup } from "./DemoMatchup";
import { loadDemoHome, loadDemoLeaderboards, loadDemoMatchup, loadDemoStats } from "@/lib/demo/screens";

const NOW = new Date("2026-12-25T12:00:00Z");

/**
 * Nothing on the screen can write: no fields to type in, only forms that load
 * another demo screen, and only links within the demo or out to sign in.
 */
function expectNothingThatWrites(container: HTMLElement) {
  for (const form of container.querySelectorAll("form")) {
    expect(form.getAttribute("method")).toBe("get");
    expect(form.getAttribute("action")).toMatch(/^\/demo(\/|$)/);
  }
  expect(screen.queryAllByRole("textbox")).toHaveLength(0);
  for (const link of screen.getAllByRole("link")) {
    expect(link.getAttribute("href")).toMatch(/^\/(demo(\/|\?|$)|sign-in$)/);
  }
  // The only buttons explain a number, pick a time range or show the Players chosen.
  for (const button of screen.queryAllByRole("button")) {
    expect(button).toHaveAccessibleName(/^(About .+|Close|10 Games|7 Days|1 Month|Show)$/);
  }
}

// The demo's screens are made on the server: none of them asks the API.
beforeEach(() => {
  global.fetch = jest.fn(() => Promise.reject(new Error("The demo must not call the API."))) as unknown as typeof fetch;
});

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

describe("the demo's Match Statistics", () => {
  it("is labelled Demo and shows the invented Player's last 10 Matches", async () => {
    render(<DemoStats {...await loadDemoStats(NOW)} />);
    expect(screen.getAllByText("Demo").length).toBeGreaterThan(0);
    expect(screen.getByRole("heading", { name: "Match Statistics" })).toBeInTheDocument();
    const record = screen.getByText("Record").parentElement!;
    const [wins, losses] = within(record).getByText(/^\d+–\d+$/).textContent!.split("–").map(Number);
    expect(wins! + losses!).toBe(10);
  });

  it("changes the time range without asking the API", async () => {
    const stats = await loadDemoStats(NOW);
    render(<DemoStats {...stats} />);
    fireEvent.click(screen.getByRole("button", { name: "1 Month" }));
    const month = stats.byHorizon["30days"].record;
    expect(screen.getByText(`${month.wins}–${month.losses}`)).toBeInTheDocument();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("offers nothing that writes", async () => {
    const { container } = render(<DemoStats {...await loadDemoStats(NOW)} />);
    expectNothingThatWrites(container);
  });
});

describe("the demo's Matchup Projection", () => {
  const chosen = (label: string) => {
    const select = screen.getByRole("combobox", { name: label }) as HTMLSelectElement;
    return select.options[select.selectedIndex]!.textContent;
  };

  it("starts with the invented Player's latest Match lineup, labelled Demo", async () => {
    render(<DemoMatchup {...await loadDemoMatchup(NOW)} />);
    expect(screen.getAllByText("Demo").length).toBeGreaterThan(0);
    expect(screen.getByRole("heading", { name: "Matchup Projection" })).toBeInTheDocument();
    expect([chosen("Partner"), chosen("Opponent 1"), chosen("Opponent 2")]).toEqual([
      "Tobias Ferro",
      "Dario Stone",
      "Noor Haddad",
    ]);
    expect(screen.getByText("Win probability")).toBeInTheDocument();
  });

  it("shows the Players asked for", async () => {
    render(<DemoMatchup {...await loadDemoMatchup(NOW, { partner: "demo-p02", opp1: "demo-p03", opp2: "demo-p04" })} />);
    expect([chosen("Partner"), chosen("Opponent 1"), chosen("Opponent 2")]).toEqual([
      "Juniper Hale",
      "Ellis Marsh",
      "Sasha Quill",
    ]);
  });

  it("goes back to the latest lineup when the same Player is asked for twice, or one who isn't in the demo", async () => {
    for (const asked of [
      { partner: "demo-p02", opp1: "demo-p02", opp2: "demo-p04" },
      { partner: "demo-p01", opp1: "demo-p03", opp2: "demo-p04" },
      { partner: "someone-real", opp1: "demo-p03", opp2: "demo-p04" },
    ]) {
      const { lineup } = await loadDemoMatchup(NOW, asked);
      expect(lineup).toEqual((await loadDemoMatchup(NOW)).lineup);
    }
  });

  it("offers nothing that writes: no Share and no Invite", async () => {
    const { container } = render(<DemoMatchup {...await loadDemoMatchup(NOW)} />);
    expectNothingThatWrites(container);
    expect(screen.queryByRole("button", { name: /share/i })).toBeNull();
    expect(screen.queryByText(/invite/i)).toBeNull();
  });
});

describe("the demo's screens", () => {
  it("link to each other", async () => {
    render(<DemoStats {...await loadDemoStats(NOW)} />);
    const tabs = within(screen.getByRole("navigation", { name: /demo screens/i })).getAllByRole("link");
    expect(tabs.map((t) => [t.textContent, t.getAttribute("href")])).toEqual([
      ["Home", "/demo"],
      ["Leaderboards", "/demo/leaderboards"],
      ["Stats", "/demo/stats"],
      ["Matchup", "/demo/matchup"],
    ]);
  });
});
