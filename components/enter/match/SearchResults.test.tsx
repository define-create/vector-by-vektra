/**
 * @jest-environment jsdom
 */

/**
 * Telling same-name Players apart in "Search or add" (#80): each shows how
 * many Matches and when they last played, and a Player in a merge review no
 * Admin has decided yet is marked. Both stay choosable. Every name is made up.
 */

import { render, screen, fireEvent } from "@testing-library/react";
import SearchResults from "./SearchResults";
import ConfirmNewPlayer from "./ConfirmNewPlayer";
import type { FoundPlayer } from "./usePlayerSearch";

const NOW = new Date("2026-12-24T17:00:00Z");
const casey = (id: string, more: Partial<FoundPlayer> = {}): FoundPlayer => ({
  id,
  displayName: "Casey",
  matchCount: 12,
  lastPlayed: { at: "2026-12-20T23:00:00Z", event: "Tuesday Ladder" },
  waitingMerge: false,
  ...more,
});

beforeAll(() => jest.useFakeTimers({ now: NOW }));
afterAll(() => jest.useRealTimers());

const row = (name: RegExp) => screen.getAllByRole("button").filter((b) => name.test(b.textContent ?? ""));

it("says how many Matches and when each Player with a shared name last played", () => {
  const shown = [casey("c1"), casey("c2", { displayName: "casey", matchCount: 0, lastPlayed: null })];
  render(<SearchResults shown={shown} newName={null} onPick={jest.fn()} onNew={jest.fn()} />);
  expect(row(/Casey/i).map((b) => b.textContent)).toEqual([
    "Casey12 matches · last played Dec 20 · Tuesday Ladder",
    "caseyNo matches yet",
  ]);
});

it("keeps a unique name as it was: just its Matches", () => {
  render(<SearchResults shown={[casey("c1")]} newName={null} onPick={jest.fn()} onNew={jest.fn()} />);
  expect(screen.getByRole("button").textContent).toBe("Casey12 matches");
});

it("marks a Player waiting for an Admin's merge review, who can still be chosen", () => {
  const onPick = jest.fn();
  render(<SearchResults shown={[casey("c1", { waitingMerge: true })]} newName={null} onPick={onPick} onNew={jest.fn()} />);
  expect(screen.getByText("Possible duplicate, waiting for an Admin")).toBeTruthy();
  fireEvent.click(screen.getByRole("button"));
  expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: "c1" }));
});

it("tells look-alikes apart the same way before a new name is added", () => {
  const similar = [casey("c1"), casey("c2", { lastPlayed: { at: "2026-11-03T23:00:00Z", event: null }, waitingMerge: true })];
  render(<ConfirmNewPlayer name="Casey" similar={similar} onPick={jest.fn()} onAdd={jest.fn()} onBack={jest.fn()} />);
  expect(screen.getByText("12 matches · last played Dec 20 · Tuesday Ladder")).toBeTruthy();
  expect(screen.getByText("12 matches · last played Nov 3")).toBeTruthy();
  expect(screen.getByText("Possible duplicate, waiting for an Admin")).toBeTruthy();
});
