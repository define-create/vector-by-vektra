/**
 * Club merge on the Club screen (#86): asking another Club with its link,
 * merging directly with the confirmation, accepting and declining a request,
 * withdrawing one, and a Guest being sent to add an email. Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const push = jest.fn();
const refresh = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));

import { ClubMergeSection, movesText } from "./ClubMergeSection";

const MOVES = { matches: 12, events: 1, members: 6, roles: 2, reviews: 0 };
const EMPTY = { emailNeeded: false, asked: null, incoming: [], directTargets: [] };
let state: Record<string, unknown>;
const fetchMock = jest.fn();
const onChanged = jest.fn();

const reply = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });
const sent = (url: string) =>
  fetchMock.mock.calls.filter(([u, init]) => u === url && init?.method === "POST").map(([, init]) => JSON.parse(init.body));

beforeEach(() => {
  jest.clearAllMocks();
  state = { ...EMPTY };
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    if (url === "/api/admin/club/merge" && !init) return reply(200, state);
    if (url === "/api/admin/club/merge" && body?.preview) {
      if (body.link?.includes("dead")) return reply(404, { error: "This link no longer works. Ask a member for the current one." });
      return reply(200, { into: { id: "club-harbour", name: "Harbour Lane" }, moves: MOVES, direct: Boolean(body.clubId) });
    }
    if (url === "/api/admin/club/merge") {
      if (body.clubId) return reply(200, { outcome: "merged", intoClubId: body.clubId });
      state = { ...state, asked: { id: "q1", club: { id: "club-harbour", name: "Harbour Lane" }, requestedBy: "Blake" } };
      return reply(200, { outcome: "asked" });
    }
    if (url.startsWith("/api/admin/club/merge/")) {
      const outcome = { accept: "merged", decline: "declined", withdraw: "withdrawn" }[body.action as string];
      state = { ...state, asked: null, incoming: [] };
      return reply(200, { outcome });
    }
    throw new Error(`unexpected ${url}`);
  });
  global.fetch = fetchMock as unknown as typeof fetch;
});

it("says what moves in words", () => {
  expect(movesText(MOVES)).toBe("12 Matches, 1 Event, 6 Members and 2 roles");
  expect(movesText({ matches: 0, events: 0, members: 1, roles: 0, reviews: 0 })).toBe("1 Member");
});

it("asks the other Club's Admins with its link, then waits and can withdraw", async () => {
  render(<ClubMergeSection clubName="Pier Smashers" onChanged={onChanged} />);
  fireEvent.change(await screen.findByLabelText("The other Club’s join link"), {
    target: { value: "https://vector.example/join/abc123" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));

  expect(await screen.findByText("Merge Pier Smashers into Harbour Lane?")).toBeInTheDocument();
  expect(screen.getByText(/Moving: 12 Matches, 1 Event, 6 Members and 2 roles/)).toBeInTheDocument();
  expect(screen.getByText(/Nothing moves until one of them does/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Ask Harbour Lane’s Admins" }));

  expect(await screen.findByRole("status")).toHaveTextContent("Harbour Lane’s Admins were asked");
  expect(sent("/api/admin/club/merge")).toEqual([
    { link: "https://vector.example/join/abc123", preview: true },
    { link: "https://vector.example/join/abc123" },
  ]);
  expect(screen.getByText(/Waiting for Harbour Lane's Admins to accept/)).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Withdraw the request" }));
  await waitFor(() => expect(sent("/api/admin/club/merge/q1")).toEqual([{ action: "withdraw" }]));
  expect(await screen.findByLabelText("The other Club’s join link")).toBeInTheDocument();
});

it("shows the server's words for a link that doesn't work", async () => {
  render(<ClubMergeSection clubName="Pier Smashers" onChanged={onChanged} />);
  fireEvent.change(await screen.findByLabelText("The other Club’s join link"), { target: { value: "dead-link" } });
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("This link no longer works");
});

it("merges directly into another Club of the Admin's, after saying it can't be undone", async () => {
  state = { ...EMPTY, directTargets: [{ id: "club-harbour", name: "Harbour Lane" }] };
  render(<ClubMergeSection clubName="Pier Smashers" onChanged={onChanged} />);
  fireEvent.click(await screen.findByRole("button", { name: "Merge into Harbour Lane" }));

  expect(await screen.findByText("This can’t be undone.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(sent("/api/admin/club/merge")).toEqual([{ clubId: "club-harbour", preview: true }]);

  fireEvent.click(screen.getByRole("button", { name: "Merge into Harbour Lane" }));
  await screen.findByText("This can’t be undone.");
  fireEvent.click(screen.getByRole("button", { name: "Merge into Harbour Lane" }));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/command"));
  expect(sent("/api/admin/club/merge").at(-1)).toEqual({ clubId: "club-harbour" });
});

it("accepts a Club's request after the confirmation", async () => {
  state = { ...EMPTY, incoming: [{ id: "q2", club: { id: "club-pier", name: "Pier Smashers" }, requestedBy: "Blake", moves: MOVES }] };
  render(<ClubMergeSection clubName="Harbour Lane" onChanged={onChanged} />);

  expect(await screen.findByText("Pier Smashers asks to merge into Harbour Lane.")).toBeInTheDocument();
  expect(screen.getByText("Asked by Blake. Moving here: 12 Matches, 1 Event, 6 Members and 2 roles.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Accept" }));
  expect(screen.getByText(/This can't be undone/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Merge Pier Smashers into Harbour Lane" }));

  expect(await screen.findByRole("status")).toHaveTextContent("Club merge done. Everything has moved into this Club.");
  expect(sent("/api/admin/club/merge/q2")).toEqual([{ action: "accept" }]);
  expect(onChanged).toHaveBeenCalled();
});

it("declines a Club's request", async () => {
  state = { ...EMPTY, incoming: [{ id: "q3", club: { id: "club-pier", name: "Pier Smashers" }, requestedBy: "Blake", moves: MOVES }] };
  render(<ClubMergeSection clubName="Harbour Lane" onChanged={onChanged} />);
  fireEvent.click(await screen.findByRole("button", { name: "Decline" }));
  await waitFor(() => expect(screen.queryByText(/asks to merge/)).not.toBeInTheDocument());
  expect(sent("/api/admin/club/merge/q3")).toEqual([{ action: "decline" }]);
  expect(onChanged).not.toHaveBeenCalled();
});

it("sends a Guest to add an email, and won't let them accept", async () => {
  state = {
    ...EMPTY,
    emailNeeded: true,
    incoming: [{ id: "q4", club: { id: "club-pier", name: "Pier Smashers" }, requestedBy: "Blake", moves: MOVES }],
  };
  render(<ClubMergeSection clubName="Harbour Lane" onChanged={onChanged} />);
  expect(await screen.findByRole("link", { name: "Add yours on your Profile" })).toHaveAttribute("href", "/profile");
  expect(screen.getByRole("button", { name: "Accept" })).toBeDisabled();
  expect(screen.queryByLabelText("The other Club’s join link")).not.toBeInTheDocument();
});
