/**
 * The searches on Merge / Edit Players (#50). Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { act, fireEvent, render, screen } from "@testing-library/react";
import AdminPlayersPage from "./page";

let asked: Record<string, (body: object) => Promise<void>>;

beforeEach(() => {
  asked = {};
  global.fetch = jest.fn(
    (url: string) =>
      new Promise((resolve) => {
        asked[url] = (body) => act(async () => resolve({ ok: true, json: async () => body }));
      }),
  ) as never;
});

const player = (displayName: string) => ({
  id: displayName,
  displayName,
  rating: 1000,
  claimed: false,
  trustTier: "unverified",
  userId: null,
});
const playersFor = (q: string, ...names: string[]) =>
  asked[`/api/admin/players?q=${q}`]!({ players: names.map(player) });
const type = (box: HTMLElement, value: string) => fireEvent.change(box, { target: { value } });
/** Keep, Merge and Edit each have a search box; this is Edit's. */
const editBox = () => screen.getAllByPlaceholderText("Search player…")[2]!;
const userBox = () => screen.getByPlaceholderText("Search user by email…");

it("lists the Players found, and clears them when the search is emptied", async () => {
  render(<AdminPlayersPage />);
  type(editBox(), "ave");
  await playersFor("ave", "Avery");
  expect(screen.getByText("Avery")).toBeInTheDocument();

  type(editBox(), "");
  expect(screen.queryByText("Avery")).not.toBeInTheDocument();

  // The old names don't come back while the next search runs.
  type(editBox(), "bla");
  expect(screen.queryByText("Avery")).not.toBeInTheDocument();
  await playersFor("bla", "Blake");
  expect(screen.getByText("Blake")).toBeInTheDocument();
});

it("keeps the names on screen while a longer search runs", async () => {
  render(<AdminPlayersPage />);
  type(editBox(), "a");
  await playersFor("a", "Avery", "Casey");
  type(editBox(), "av");
  expect(screen.getByText("Casey")).toBeInTheDocument();
  await playersFor("av", "Avery");
  expect(screen.queryByText("Casey")).not.toBeInTheDocument();
});

it("shows Searching while it looks for a user, then says when there is none", async () => {
  render(<AdminPlayersPage />);
  type(editBox(), "ave");
  await playersFor("ave", "Avery");
  fireEvent.click(screen.getByText("Avery"));

  type(userBox(), "nobody");
  expect(screen.getByText("Searching…")).toBeInTheDocument();
  await asked["/api/admin/users?q=nobody"]!({ users: [] });
  expect(screen.queryByText("Searching…")).not.toBeInTheDocument();
  expect(screen.getByText(/no users? found/i)).toBeInTheDocument();
});

it("leaves out an answer that arrives after the search was emptied", async () => {
  render(<AdminPlayersPage />);
  type(editBox(), "ave");
  type(editBox(), "");
  await playersFor("ave", "Avery");
  expect(screen.queryByText("Avery")).not.toBeInTheDocument();
});
