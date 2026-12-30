/**
 * The tab bar (#115, docs/design.md): Home and Stats with an icon over their name, and Match in
 * the middle as a raised round green button. The open tab is green and marked as the current page.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen } from "@testing-library/react";

let mockPath = "/command";
jest.mock("next/navigation", () => ({ usePathname: () => mockPath }));

import BottomNav from "./BottomNav";

const classesOf = (el: Element) => el.getAttribute("class")!.split(/\s+/);

function open(path: string) {
  mockPath = path;
  render(<BottomNav />);
  return {
    home: screen.getByRole("link", { name: "Home" }),
    match: screen.getByRole("link", { name: "Record a Match" }),
    stats: screen.getByRole("link", { name: "Stats" }),
  };
}

it("goes where Home, Match and Stats go", () => {
  const { home, match, stats } = open("/command");
  expect(home).toHaveAttribute("href", "/command");
  expect(match).toHaveAttribute("href", "/enter");
  expect(stats).toHaveAttribute("href", "/stats");
});

it("is 68px tall and zinc-950, with a zinc-800 line along its top", () => {
  open("/command");
  const bar = screen.getByRole("navigation");
  expect(classesOf(bar)).toEqual(expect.arrayContaining(["bg-background", "border-t", "border-zinc-800", "pb-safe"]));
  expect(classesOf(bar.firstElementChild!.firstElementChild!)).toContain("h-17");
});

it.each([
  ["/command", "home"],
  ["/command/matches", "home"],
  ["/stats", "stats"],
  ["/stats/events", "stats"],
] as const)("on %s, marks %s as the current page in emerald-400, and the other zinc-400", (path, current) => {
  const tabs = open(path);
  const other = current === "home" ? tabs.stats : tabs.home;
  expect(tabs[current]).toHaveAttribute("aria-current", "page");
  expect(classesOf(tabs[current])).toContain("text-action-text");
  expect(other).not.toHaveAttribute("aria-current");
  expect(classesOf(other)).toContain("text-meta");
  expect(tabs.match).not.toHaveAttribute("aria-current");
});

it("marks Match as the current page while Enter Match is open, and neither Home nor Stats", () => {
  const { home, match, stats } = open("/enter");
  expect(match).toHaveAttribute("aria-current", "page");
  expect(home).not.toHaveAttribute("aria-current");
  expect(stats).not.toHaveAttribute("aria-current");
});

it("gives Home and Stats a 24px outline icon over their name, in 13px semibold sentence case (#121)", () => {
  const { home, stats } = open("/command");
  for (const [tab, name] of [[home, "Home"], [stats, "Stats"]] as const) {
    const icon = tab.querySelector("svg")!;
    expect(icon).toHaveAttribute("width", "24");
    expect(icon).toHaveAttribute("fill", "none");
    const words = screen.getByText(name);
    expect(tab).toContainElement(words);
    expect(Boolean(icon.compareDocumentPosition(words) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
    expect(classesOf(words)).toEqual(expect.arrayContaining(["text-caption", "font-semibold"]));
    expect(classesOf(words)).not.toContain("uppercase");
  }
});

it("draws Match as a raised 56px emerald-500 circle with a 28px zinc-950 plus, ringed by 6px of the background", () => {
  const { match } = open("/command");
  const circle = match.querySelector("svg")!.parentElement!;
  expect(classesOf(circle)).toEqual(
    expect.arrayContaining(["size-14", "rounded-full", "bg-action", "text-action-ink", "ring-6", "ring-background"]),
  );
  expect(classesOf(circle).some((c) => /^-mt-/.test(c))).toBe(true);
  const plus = match.querySelector("svg")!;
  expect(plus).toHaveAttribute("width", "28");
  expect(plus).toHaveAttribute("stroke-width", "2.25");
});

it("labels Match \"Match\" under the circle, 13px semibold zinc-300, on every screen (#121)", () => {
  for (const path of ["/command", "/enter", "/stats"]) {
    const { match } = open(path);
    const words = match.querySelector("span:last-child")!;
    expect(words).toHaveTextContent("Match");
    expect(words).toHaveAttribute("aria-hidden", "true");
    expect(classesOf(words)).toEqual(expect.arrayContaining(["text-caption", "font-semibold", "text-sub"]));
    document.body.innerHTML = "";
  }
});

it("can be tapped across at least 44px on every tab", () => {
  const { home, match, stats } = open("/command");
  for (const tab of [home, match, stats]) {
    expect(classesOf(tab)).toEqual(expect.arrayContaining(["min-h-11", "min-w-11"]));
  }
});
