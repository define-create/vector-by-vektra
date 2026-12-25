/**
 * The Admin's Club screen (#85): its Members, removing one, and closing or
 * deleting the Club. Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const push = jest.fn();
const refresh = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));

import AdminClubPage from "./page";

const OPEN = { name: "Harbour Lane", closed: false, matches: 0, mayDelete: true, mayClose: true };
let club: typeof OPEN;
let members: { playerId: string; displayName: string }[];
const fetchMock = jest.fn();

const reply = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });

beforeEach(() => {
  jest.clearAllMocks();
  club = { ...OPEN };
  members = [
    { playerId: "p-alex", displayName: "Alex Moreno" },
    { playerId: "p-blake", displayName: "Blake Chen" },
  ];
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    if (url === "/api/admin/club" && method === "GET") return reply(200, club);
    if (url === "/api/admin/club/members") return reply(200, { members });
    if (url === "/api/admin/club/merge") return reply(200, { emailNeeded: false, asked: null, incoming: [], directTargets: [] });
    if (url.startsWith("/api/admin/club/members?") && method === "DELETE") {
      members = members.filter((m) => !url.includes(m.playerId));
      return reply(200, { ok: true });
    }
    if (url === "/api/admin/club/close") {
      club = { ...club, closed: true };
      return reply(200, { ok: true });
    }
    if (url === "/api/admin/club" && method === "DELETE") return reply(200, { ok: true, voided: 0 });
    throw new Error(`unexpected ${method} ${url}`);
  });
  global.fetch = fetchMock as unknown as typeof fetch;
});

const memberNames = () =>
  within(screen.getByRole("list", { name: "Members" }))
    .queryAllByRole("listitem")
    .map((li) => li.querySelector("p")?.textContent);

it("lists the Members, and finds one by name", async () => {
  render(<AdminClubPage />);
  await waitFor(() => expect(memberNames()).toEqual(["Alex Moreno", "Blake Chen"]));
  fireEvent.change(screen.getByLabelText("Find a Member"), { target: { value: "bla" } });
  expect(memberNames()).toEqual(["Blake Chen"]);
});

it("removes a Member after asking, and reminds the Admin about the join link", async () => {
  render(<AdminClubPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Remove Blake Chen" }));
  fireEvent.click(screen.getByRole("button", { name: "Remove Blake Chen" }));

  expect(await screen.findByRole("status")).toHaveTextContent("Blake Chen was removed. They can come back with the join link");
  expect(fetchMock).toHaveBeenCalledWith("/api/admin/club/members?playerId=p-blake", { method: "DELETE" });
  await waitFor(() => expect(memberNames()).toEqual(["Alex Moreno"]));
});

it("shows why a removal was refused", async () => {
  const error = "They're this Club's only Admin. Make someone else an Admin first.";
  render(<AdminClubPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Remove Alex Moreno" }));
  fetchMock.mockResolvedValueOnce(reply(409, { error }));
  fireEvent.click(screen.getByRole("button", { name: "Remove Alex Moreno" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(error);
});

it("closes the Club after asking, and then says it's closed", async () => {
  render(<AdminClubPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Close the Club" }));
  fireEvent.click(screen.getByRole("button", { name: "Close Harbour Lane" }));

  expect(await screen.findByText("This Club is closed. Its history stays.")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Close the Club" })).not.toBeInTheDocument();
  expect(refresh).toHaveBeenCalled();
});

it("deletes a Club with no Matches after asking, then goes Home", async () => {
  render(<AdminClubPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Delete the Club" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete Harbour Lane" }));

  await waitFor(() => expect(push).toHaveBeenCalledWith("/command"));
  expect(fetchMock).toHaveBeenCalledWith("/api/admin/club", { method: "DELETE" });
});

it("offers no deletion for a Club with Matches, and says to close it instead", async () => {
  club = { ...OPEN, matches: 12, mayDelete: false };
  render(<AdminClubPage />);
  expect(await screen.findByText(/A Club with Matches can't be deleted/)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Delete the Club" })).not.toBeInTheDocument();
});

it("warns the Vector Team that deleting voids the Matches", async () => {
  club = { ...OPEN, matches: 12, mayDelete: true };
  render(<AdminClubPage />);
  expect(await screen.findByText(/its 12 Matches are voided everywhere, and Ratings are recalculated/)).toBeInTheDocument();
});

it("offers no closing for a Club that's closed, or the Founders Club", async () => {
  club = { ...OPEN, closed: true };
  const { unmount } = render(<AdminClubPage />);
  expect(await screen.findByText("This Club is closed. Its history stays.")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Close the Club" })).not.toBeInTheDocument();
  unmount();

  club = { ...OPEN, name: "Founders Club", mayClose: false, mayDelete: false, matches: 40 };
  render(<AdminClubPage />);
  expect(await screen.findByRole("heading", { name: "Founders Club" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Close the Club" })).not.toBeInTheDocument();
});
