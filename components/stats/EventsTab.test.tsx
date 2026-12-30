/**
 * Stats › Events opens on the last Event the Player played in (#94), marked
 * "Your last Event". The picker still changes it. Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

jest.mock("@/components/events/Podium", () => ({
  Podium: ({ action }: { action?: React.ReactNode }) => <div>podium{action}</div>,
}));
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

describe("sharing the Podium (#106)", () => {
  const riley = { id: "p-riley", displayName: "Riley Chen", rating: 1000, wins: 3, losses: 0, rank: 1, tied: false };
  const share = { name: "Share" };

  beforeEach(() => {
    fetchMock.mockImplementation(async (url: string) =>
      url === "/api/events/share"
        ? { ok: true, json: async () => ({ token: "t0k3n", url: "/p/t0k3n" }) }
        : { ok: true, json: async () => ({ leaderboard: [riley], matches: [{}] }) },
    );
  });

  it("offers Share on the Podium to a Player who played in the Event", async () => {
    render(<EventsTab initialTags={tags} lastEvent="Holiday Cup" hasPlayer myPlayerId="p-riley" />);

    expect(await screen.findByRole("button", share)).toBeInTheDocument();
  });

  it("doesn't offer it to a Player who didn't play in the Event", async () => {
    render(<EventsTab initialTags={tags} lastEvent="Holiday Cup" hasPlayer myPlayerId="p-kit" />);

    await screen.findByText("leaderboard");
    expect(screen.queryByRole("button", share)).not.toBeInTheDocument();
  });

  it("doesn't offer it to an Account with no Player", async () => {
    render(<EventsTab initialTags={tags} lastEvent="Holiday Cup" hasPlayer={false} myPlayerId={null} />);

    await screen.findByText("leaderboard");
    expect(screen.queryByRole("button", share)).not.toBeInTheDocument();
  });

  it("shares the Event shown and opens the sheet with the link's picture", async () => {
    render(<EventsTab initialTags={tags} lastEvent="Holiday Cup" hasPlayer myPlayerId="p-riley" />);
    fireEvent.click(await screen.findByRole("button", share));

    expect(await screen.findByRole("dialog", { name: "Share the Podium" })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/events/share", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ tag: "Holiday Cup" }),
    }));
    expect(screen.getByRole("img", { name: "The shared Podium" })).toHaveAttribute("src", "/api/og/podium/t0k3n");
    expect(screen.getByText("Anyone with the link sees this Podium. Nothing else from your Club.")).toBeInTheDocument();
  });

  it("copies the whole link", async () => {
    const writeText = jest.fn(async () => {});
    Object.assign(navigator, { clipboard: { writeText } });
    render(<EventsTab initialTags={tags} lastEvent="Holiday Cup" hasPlayer myPlayerId="p-riley" />);
    fireEvent.click(await screen.findByRole("button", share));

    fireEvent.click(await screen.findByRole("button", { name: "Copy link" }));

    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/p/t0k3n`));
  });

  it("hands the link to the phone's share sheet where there is one", async () => {
    const nativeShare = jest.fn(async () => {});
    Object.assign(navigator, { share: nativeShare });
    render(<EventsTab initialTags={tags} lastEvent="Holiday Cup" hasPlayer myPlayerId="p-riley" />);
    fireEvent.click(await screen.findByRole("button", share));

    fireEvent.click(await screen.findByRole("button", { name: "Share…" }));

    await waitFor(() =>
      expect(nativeShare).toHaveBeenCalledWith({ title: "Holiday Cup Podium", url: `${window.location.origin}/p/t0k3n` }),
    );
    delete (navigator as { share?: unknown }).share;
  });

  it("copies the link from Share… where the phone has no share sheet", async () => {
    const writeText = jest.fn(async () => {});
    Object.assign(navigator, { clipboard: { writeText } });
    render(<EventsTab initialTags={tags} lastEvent="Holiday Cup" hasPlayer myPlayerId="p-riley" />);
    fireEvent.click(await screen.findByRole("button", share));

    fireEvent.click(await screen.findByRole("button", { name: "Share…" }));

    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/p/t0k3n`));
    expect(await screen.findByRole("button", { name: "Copied" })).toBeInTheDocument();
  });
});

it("says Event once above the search: the heading with its ⓘ, while screen readers still hear the field as Event", () => {
  render(<EventsTab initialTags={tags} lastEvent={null} hasPlayer />);

  const field = screen.getByRole("textbox", { name: "Event" });
  const label = document.querySelector(`label[for="${field.id}"]`)!;
  expect(label).toHaveClass("sr-only");
  expect(screen.getAllByText("Event").filter((el) => !el.classList.contains("sr-only"))).toHaveLength(1);
});
