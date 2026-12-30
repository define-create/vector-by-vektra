/**
 * The public demo (#74, #75, #132, #133): its Home, and its Stats tabs (Match Stats,
 * Matchup and Events), made from the invented Club and laid out as the app's.
 * Every screen says "Demo" once, in the header, and offers nothing that writes.
 * Its Match button opens a sheet that explains recording.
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
const push = jest.fn();
const redirect = jest.fn((to: string) => {
  throw new Error(`redirect:${to}`);
});
jest.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/demo",
  redirect: (to: string) => redirect(to),
}));

import { DemoHome } from "./DemoHome";
import { DemoEvents } from "./DemoEvents";
import { DemoStats } from "./DemoStats";
import { DemoMatchup } from "./DemoMatchup";
import { loadDemoHome, loadDemoEvents, loadDemoMatchup, loadDemoStats } from "@/lib/demo/screens";
import OldLeaderboardsPage from "@/app/demo/leaderboards/page";

const NOW = new Date("2026-12-25T12:00:00Z");
const classesOf = (el: Element) => (el.getAttribute("class") ?? "").split(/\s+/);

/**
 * Nothing on the screen can write: no fields to type in, only forms that load
 * another demo screen, and only links within the demo or out to Start.
 */
function expectNothingThatWrites(container: HTMLElement) {
  for (const form of container.querySelectorAll("form")) {
    expect(form.getAttribute("method")).toBe("get");
    expect(form.getAttribute("action")).toMatch(/^\/demo(\/|$)/);
  }
  expect(screen.queryAllByRole("textbox")).toHaveLength(0);
  for (const link of screen.getAllByRole("link")) {
    expect(link.getAttribute("href")).toMatch(/^\/(demo(\/|\?|$)|start$)/);
  }
  // The only buttons explain a number, pick a time range, show the Players chosen, open a Stats
  // tab, or explain recording.
  for (const button of screen.queryAllByRole("button")) {
    expect(button).toHaveAccessibleName(/^(About .+|Close|10 Games|7 Days|1 Month|Show|Match Stats|Matchup|Events|Record a Match|Keep looking around)$/);
  }
}

// The demo's screens are made on the server: none of them asks the API.
beforeEach(() => {
  push.mockClear();
  global.fetch = jest.fn(() => Promise.reject(new Error("The demo must not call the API."))) as unknown as typeof fetch;
});

describe("the demo's Home", () => {
  it("is labelled Demo and says nothing is saved", async () => {
    render(<DemoHome {...await loadDemoHome(NOW)} />);
    expect(screen.getByText(/nothing here is saved/i)).toBeInTheDocument();
  });

  it("shows the invented Player's Home, laid out as the app's: Rating, Drivers and Matches", async () => {
    render(<DemoHome {...await loadDemoHome(NOW)} />);
    expect(screen.getByText("Maple Court Club")).toBeInTheDocument();
    expect(screen.getByText("Your Rating")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Key Drivers" })).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Recent Matches" })).toBeInTheDocument();
    // Two ⓘ (#139): one for the Rating and one for the three Key Drivers.
    expect(screen.getAllByRole("button", { name: /^About / }).map((b) => b.getAttribute("aria-label"))).toEqual(["About Rating", "About Key Drivers"]);
    expect(screen.queryByText("Recent Performance")).not.toBeInTheDocument();
    // The app's Home has no Club snapshot and no line saying whose Home it is.
    expect(screen.queryByRole("region", { name: /leaderboard/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/looking around as/i)).not.toBeInTheDocument();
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

describe("the demo's Events", () => {
  it("lists the Events and shows the latest one's Podium and Leaderboard", async () => {
    render(<DemoEvents {...await loadDemoEvents(NOW)} />);
    const events = screen.getByRole("navigation", { name: /events/i });
    expect(within(events).getAllByRole("link").map((l) => l.textContent)).toEqual([
      "Club Championship",
      "Club Classic",
      "Doubles Cup",
      "Spring Shootout",
      "Ladder Night",
    ]);
    expect(within(events).getByRole("link", { name: "Club Championship" })).toHaveAttribute("aria-current", "page");
    expect(within(events).getByRole("link", { name: "Doubles Cup" })).toHaveAttribute("href", "/demo/events?event=Doubles%20Cup");
    expect(screen.getByText("Leaderboard")).toBeInTheDocument();
    expect(screen.getByText("Gold")).toBeInTheDocument();
  });

  it("shows the Event asked for", async () => {
    render(<DemoEvents {...await loadDemoEvents(NOW, "Doubles Cup")} />);
    expect(screen.getByRole("link", { name: "Doubles Cup" })).toHaveAttribute("aria-current", "page");
  });

  it("offers nothing that writes", async () => {
    const { container } = render(<DemoEvents {...await loadDemoEvents(NOW)} />);
    expectNothingThatWrites(container);
  });

  it("is still found at its old Leaderboards address, with the Event asked for", async () => {
    await expect(OldLeaderboardsPage({ searchParams: Promise.resolve({ event: "Doubles Cup" }) })).rejects.toThrow(
      "redirect:/demo/events?event=Doubles%20Cup",
    );
    await expect(OldLeaderboardsPage({ searchParams: Promise.resolve({}) })).rejects.toThrow("redirect:/demo/events");
  });
});

describe("the demo's Match Statistics", () => {
  it("shows the invented Player's last 10 Matches", async () => {
    render(<DemoStats {...await loadDemoStats(NOW)} />);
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

  it("starts with the invented Player's latest Match lineup", async () => {
    render(<DemoMatchup {...await loadDemoMatchup(NOW)} />);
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
  const OPEN = {
    Home: async () => render(<DemoHome {...await loadDemoHome(NOW)} />),
    "Match Stats": async () => render(<DemoStats {...await loadDemoStats(NOW)} />),
    Matchup: async () => render(<DemoMatchup {...await loadDemoMatchup(NOW)} />),
    Events: async () => render(<DemoEvents {...await loadDemoEvents(NOW)} />),
  };
  const screens = Object.entries(OPEN);

  it.each(screens)("%s shows the Demo tag once, in the header, and the strip", async (_, open) => {
    await open();
    const tags = screen.getAllByText("Demo").filter((el) => el.tagName !== "B");
    expect(tags).toHaveLength(1);
    expect(screen.getByRole("banner")).toContainElement(tags[0]!);
    expect(screen.getByRole("link", { name: "Start tracking" })).toHaveAttribute("href", "/start");
  });

  it.each(screens)("%s uses the app's names: Events, never Leaderboards", async (_, open) => {
    await open();
    expect(document.body).not.toHaveTextContent(/Leaderboards/);
  });

  it.each(["Match Stats", "Matchup", "Events"] as const)("%s has the app's Stats tabs, with it chosen, and each tab opens its screen", async (name) => {
    await OPEN[name]();
    const tabs = within(screen.getByRole("tablist", { name: "Stats" })).getAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual(["Match Stats", "Matchup", "Events"]);
    expect(screen.getByRole("tab", { name })).toHaveAttribute("aria-selected", "true");
    for (const [tab, href] of [["Match Stats", "/demo/stats"], ["Matchup", "/demo/matchup"], ["Events", "/demo/events"]]) {
      fireEvent.click(screen.getByRole("tab", { name: tab }));
      if (tab !== name) expect(push).toHaveBeenLastCalledWith(href);
    }
    expect(push).toHaveBeenCalledTimes(2);
  });

  it("Matchup uses only design.md's colours", async () => {
    await OPEN.Matchup();
    // design.md's colours: its table, zinc-200 for chips and icons, emerald-600 for a pressed main
    // button, and amber-500 at 12% for a Warning notice.
    const allowed = /^(zinc-(50|200|300|400|600|700|800|900|950)|emerald-(400|500|600)|rose-(400|600)|amber-(400|500|600)|white|black|transparent)$/;
    const colour = /^(?:[a-z-]+:)*(?:bg|text|border(?:-[trblxy])?|ring|from|via|to|fill|stroke|divide|outline|shadow)-((?:[a-z]+-\d+)|\[[^\]]+\]|white|black)(?:\/[\d.]+)?$/;
    const found = [...document.body.querySelectorAll("*")].flatMap((el) =>
      (el.getAttribute("class") ?? "")
        .split(/\s+/)
        .map((c) => [c, colour.exec(c)?.[1]] as const)
        .filter(([, name]) => name && (/^\[(#|rgb)/.test(name) || /^[a-z]+-\d+$/.test(name)) && !allowed.test(name))
        .map(([c]) => c),
    );
    expect(found).toEqual([]);
  });

  /** Taps the tab bar's round Match button, and gives the sheet it opens. */
  function openMatch() {
    const bar = screen.getAllByRole("navigation").at(-1)!;
    fireEvent.click(within(bar).getByRole("button", { name: "Record a Match" }));
    return screen.getByRole("dialog", { name: "Record a Match" });
  }

  it.each(screens)("%s: Match opens the Record a Match sheet, which explains recording and offers Start", async (_, open) => {
    const { container } = await open();
    const sheet = openMatch();
    expect(within(sheet).getByRole("heading", { name: "Record a Match" })).toBeInTheDocument();
    expect(sheet).toHaveTextContent(
      "In your own Club, this is where a Match goes in: pick the four Players, type the score, done. The Demo saves nothing, so it stops here.",
    );
    expect(within(sheet).getByRole("link", { name: "Start tracking your games" })).toHaveAttribute("href", "/start");
    expect(classesOf(within(sheet).getByRole("button", { name: "Keep looking around" }))).toContain("text-sub");
    expect(within(sheet).getByRole("button", { name: "Close" })).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
    expectNothingThatWrites(container);
  });

  it("moves to the sheet as it opens, so screen readers hear its title, and back to Match as it closes", async () => {
    await OPEN.Home();
    const match = within(screen.getAllByRole("navigation").at(-1)!).getByRole("button", { name: "Record a Match" });
    match.focus();
    const sheet = openMatch();
    expect(sheet).toHaveFocus();
    fireEvent.click(within(sheet).getByRole("button", { name: "Keep looking around" }));
    expect(match).toHaveFocus();
  });

  it.each(screens.flatMap(([name, open]) => (["Keep looking around", "Close"] as const).map((button) => [name, button, open] as const)))(
    "%s: %s closes the sheet and leaves the page as it was",
    async (_, button, open) => {
      await open();
      const before = screen.getByRole("main").innerHTML;
      const sheet = openMatch();
      fireEvent.click(within(sheet).getByRole("button", { name: button }));
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(screen.getByRole("main").innerHTML).toBe(before);
      expect(push).not.toHaveBeenCalled();
    },
  );
});
