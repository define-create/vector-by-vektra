/**
 * Stats › Events opens on the last Event the Player played in (#94), marked
 * "Your last Event". The picker still changes it. Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

jest.mock("@/components/events/Podium", () => ({ Podium: () => <div>podium</div> }));
jest.mock("@/components/events/LeaderboardTable", () => ({ LeaderboardTable: () => <div>leaderboard</div> }));
jest.mock("@/components/events/EventMatchList", () => ({ EventMatchList: () => <div>matches</div> }));

import EventsTab from "./EventsTab";

const fetchMock = jest.fn();
beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockResolvedValue({ ok: true, json: async () => ({ leaderboard: [], matches: [{}] }) });
  global.fetch = fetchMock as never;
});

const tags = ["Holiday Cup", "Winter League"];

it("opens on the last Event played, marked as such", async () => {
  render(<EventsTab initialTags={tags} lastEvent="Holiday Cup" hasPlayer />);

  expect(await screen.findByText("leaderboard")).toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalledWith("/api/events?tag=Holiday%20Cup");
  expect(screen.getByText("Your last Event")).toBeInTheDocument();
  expect(screen.getByDisplayValue("Holiday Cup")).toBeInTheDocument();
  expect(screen.queryByText("Select an event to view results.")).not.toBeInTheDocument();
});

it("lets the picker change the Event, which is then not marked", async () => {
  render(<EventsTab initialTags={tags} lastEvent="Holiday Cup" hasPlayer />);
  await screen.findByText("leaderboard");

  // Every Event is listed, not just the one already chosen.
  fireEvent.focus(screen.getByDisplayValue("Holiday Cup"));
  fireEvent.mouseDown(screen.getByRole("button", { name: "Winter League" }));

  await waitFor(() => expect(fetchMock).toHaveBeenLastCalledWith("/api/events?tag=Winter%20League"));
  expect(screen.queryByText("Your last Event")).not.toBeInTheDocument();
});

it("asks to pick an Event, as today, when the Player played in none", () => {
  render(<EventsTab initialTags={tags} lastEvent={null} hasPlayer />);

  expect(screen.getByText("Select an event to view results.")).toBeInTheDocument();
  expect(fetchMock).not.toHaveBeenCalled();
});

describe("an Account with no Player (#104)", () => {
  const history = { name: "Already played here? Get your history" };

  it("gets Home's get-your-history link instead of a list with nothing to pick", () => {
    render(<EventsTab initialTags={[]} lastEvent={null} hasPlayer={false} />);

    expect(screen.getByRole("link", history)).toHaveAttribute("href", "/setup");
    expect(screen.queryByText("Select an event to view results.")).not.toBeInTheDocument();
  });

  it("still asks to pick when there are Events to pick from", () => {
    render(<EventsTab initialTags={tags} lastEvent={null} hasPlayer={false} />);

    expect(screen.getByText("Select an event to view results.")).toBeInTheDocument();
    expect(screen.getByRole("link", history)).toBeInTheDocument();
  });

  it("isn't shown to a Player", () => {
    render(<EventsTab initialTags={[]} lastEvent={null} hasPlayer />);

    expect(screen.queryByRole("link", history)).not.toBeInTheDocument();
  });
});
