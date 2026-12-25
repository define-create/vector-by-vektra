/**
 * The demo's invented Club (#74): the same file every time, made only of
 * invented names, and never read from the database.
 */

jest.mock("@/lib/db", () => {
  throw new Error("The demo must never read the database.");
});

import { readFileSync } from "fs";
import { join } from "path";
import { DEMO_NAMES, generateDemo } from "./generate";

const DAY = 24 * 60 * 60 * 1000;

describe("the demo generator", () => {
  it("makes the same Club every time", () => {
    expect(JSON.stringify(generateDemo())).toBe(JSON.stringify(generateDemo()));
  });

  it("matches the file in the repository, so the file is never stale", () => {
    const file = JSON.parse(readFileSync(join(__dirname, "demo-data.json"), "utf8"));
    expect(file).toEqual(JSON.parse(JSON.stringify(generateDemo())));
  });

  it("invents about 30 Players and about 300 Matches over about 6 months", () => {
    const demo = generateDemo();
    expect(demo.players.length).toBeGreaterThanOrEqual(25);
    expect(demo.players.length).toBeLessThanOrEqual(35);
    expect(demo.matches.length).toBeGreaterThanOrEqual(250);
    expect(demo.matches.length).toBeLessThanOrEqual(350);
    const dates = demo.matches.map((m) => Date.parse(m.matchDate));
    const days = (Math.max(...dates) - Math.min(...dates)) / DAY;
    expect(days).toBeGreaterThan(150);
    expect(days).toBeLessThan(200);
  });

  it("takes every name from the invented list", () => {
    const demo = generateDemo();
    for (const p of demo.players) expect(DEMO_NAMES).toContain(p.displayName);
    expect(new Set(demo.players.map((p) => p.displayName)).size).toBe(demo.players.length);
  });

  it("has a few Events, each with its Roster and Matches", () => {
    const demo = generateDemo();
    expect(demo.events.length).toBeGreaterThanOrEqual(3);
    for (const e of demo.events) {
      expect(e.roster.length).toBeGreaterThanOrEqual(4);
      const played = demo.matches.filter((m) => m.tag === e.name);
      expect(played.length).toBeGreaterThan(0);
      for (const m of played) for (const id of [...m.team1, ...m.team2]) expect(e.roster).toContain(id);
    }
  });

  it("gives each Player the Rating after their last Match, from the rating engine", () => {
    const demo = generateDemo();
    for (const p of demo.players) {
      const mine = demo.snapshots.filter((s) => s.playerId === p.id);
      if (mine.length === 0) continue;
      expect(p.rating).toBeCloseTo(mine[mine.length - 1]!.rating, 6);
    }
    // Ratings moved away from where everyone starts.
    expect(new Set(demo.players.map((p) => Math.round(p.rating))).size).toBeGreaterThan(10);
  });

  it("has a viewer who has played plenty", () => {
    const demo = generateDemo();
    const played = demo.matches.filter((m) => [...m.team1, ...m.team2].includes(demo.viewerId));
    expect(played.length).toBeGreaterThanOrEqual(40);
  });
});
