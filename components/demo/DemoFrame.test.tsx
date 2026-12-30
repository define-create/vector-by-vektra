/**
 * The Demo looks like the app (#114, #132): the app's header with the Demo tag on the right and no
 * gear or Profile, a Demo strip under it with Start tracking, and the app's tab bar, where Match
 * opens a sheet that explains recording (#133).
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen, within } from "@testing-library/react";

jest.mock("next/navigation", () => ({ usePathname: () => "/somewhere-else" }));

import { DemoFrame } from "./DemoFrame";

const classesOf = (el: Element) => (el.getAttribute("class") ?? "").split(/\s+/);

function open(tab: "home" | "stats" = "home") {
  render(
    <DemoFrame clubName="Harbour Lane Pickleball" tab={tab}>
      <p>Screen</p>
    </DemoFrame>,
  );
}

it("puts the wordmark above the invented Club's name, centred, with the Demo tag on the right", () => {
  open();
  expect(screen.getByRole("banner")).toBeInTheDocument();
  const wordmark = screen.getByText("Vector");
  const club = screen.getByText("Harbour Lane Pickleball");
  expect(wordmark).toHaveStyle({ fontSize: "12px" });
  expect(Boolean(wordmark.compareDocumentPosition(club) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
  expect(classesOf(club)).toEqual(expect.arrayContaining(["truncate", "text-headline", "text-ink"]));
  const centre = wordmark.closest(".inset-x-15");
  expect(centre).not.toBeNull();
  expect(centre).toContainElement(club);
  const tag = within(screen.getByRole("banner")).getByText("Demo");
  expect(centre).not.toContainElement(tag);
});

it("draws the Demo tag as the mockup: a 28px pill, amber-400 capitals on amber at 12%", () => {
  open();
  const tag = within(screen.getByRole("banner")).getByText("Demo");
  expect(classesOf(tag)).toEqual(expect.arrayContaining(["h-7", "rounded-full", "px-2.5", "bg-warn/12", "text-warn", "text-label"]));
});

it("has no gear and no Profile", () => {
  open();
  expect(screen.queryByRole("link", { name: "Admin" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Profile" })).not.toBeInTheDocument();
});

it("has a Demo strip under the header: 44px, amber at 12%, 12px corners, with Start tracking to Start", () => {
  open();
  const words = screen.getByText(/nothing here is saved/);
  expect(words).toHaveTextContent("Demo · nothing here is saved");
  expect(classesOf(within(words).getByText("Demo"))).toEqual(expect.arrayContaining(["font-semibold", "text-warn"]));
  expect(classesOf(words)).toEqual(expect.arrayContaining(["text-small", "text-zinc-200"]));
  const strip = words.parentElement!;
  expect(classesOf(strip)).toEqual(expect.arrayContaining(["min-h-11", "bg-warn/12", "rounded-control"]));
  const start = within(strip).getByRole("link", { name: "Start tracking" });
  expect(start).toHaveAttribute("href", "/start");
  expect(classesOf(start)).toContain("text-action-text");
  expect(Boolean(screen.getByRole("banner").compareDocumentPosition(strip) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
});

it.each([
  ["home", "Home"],
  ["stats", "Stats"],
] as const)("has the app's tab bar, with %s open, Home and Stats in the Demo, and Match a button that opens a sheet", (tab, name) => {
  open(tab);
  const bar = screen.getAllByRole("navigation").at(-1)!;
  const home = within(bar).getByRole("link", { name: "Home" });
  const stats = within(bar).getByRole("link", { name: "Stats" });
  const match = within(bar).getByRole("button", { name: "Record a Match" });
  expect(home).toHaveAttribute("href", "/demo");
  expect(stats).toHaveAttribute("href", "/demo/stats");
  expect(match).toHaveAttribute("aria-haspopup", "dialog");
  expect(within(bar).queryByRole("link", { name: "Record a Match" })).not.toBeInTheDocument();
  expect(within(bar).getByRole("link", { name })).toHaveAttribute("aria-current", "page");
  expect(within(bar).getAllByRole("link").filter((l) => l.getAttribute("aria-current"))).toHaveLength(1);
});

it("keeps the header, the strip and the tab bar on screen, with only the screen between them scrolling", () => {
  open();
  const frame = screen.getByRole("banner").parentElement!;
  expect(classesOf(frame)).toEqual(expect.arrayContaining(["flex", "flex-col", "overflow-hidden"]));
  expect(classesOf(screen.getByRole("main"))).toEqual(expect.arrayContaining(["flex-1", "overflow-y-auto"]));
});

it("has none of the old Demo: no amber box, no pill tabs, no footer", () => {
  open();
  expect(screen.queryByText(/An invented Club after six months/)).not.toBeInTheDocument();
  expect(screen.queryByRole("navigation", { name: /demo screens/i })).not.toBeInTheDocument();
  expect(screen.queryByText(/ask someone in it for their Club/)).not.toBeInTheDocument();
  expect(screen.queryByText(/Already playing/)).not.toBeInTheDocument();
});
