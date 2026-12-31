/**
 * Home's three states from the New Player rule (#95): no Matches, 1 to 4,
 * and 5 or more, which is unchanged. After joining a Club and asking to add
 * the Matches recorded for you, a done notice (#134). The cards that read their own data are
 * stood in for. Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("next/navigation", () => ({ redirect: jest.fn() }));
jest.mock("@/lib/db", () => ({ prisma: {} }));
jest.mock("@/lib/services/preview-mode", () => ({ ...jest.requireActual("@/lib/services/preview-mode"), getNewPlayerState: jest.fn() }));
jest.mock("@/lib/services/club-home", () => ({ getLastEvent: jest.fn() }));
jest.mock("@/lib/screen-data/database", () => ({ databaseSourceFor: jest.fn(() => "club-source") }));
jest.mock("@/lib/services/open-club", () => ({ openClubIdOf: jest.fn() }));
jest.mock("@/lib/services/club-merge", () => ({ unseenMergeNotices: jest.fn(async () => []) }));
jest.mock("@/lib/services/guest-admin-email", () => ({ guestAdminEmailAsk: jest.fn(async () => null) }));
jest.mock("@/lib/services/joining", () => ({ askedWhenJoining: jest.fn(async () => null) }));
const card = (name: string) => {
  const Card = () => <p>{name} card</p>;
  Card.displayName = `${name}Card`;
  return Card;
};
jest.mock("./RatingCard", () => card("Rating"));
jest.mock("./DriversGrid", () => card("Drivers"));
jest.mock("./MatchHistorySection", () => card("Match history"));
jest.mock("@/lib/services/dispute-notices", () => ({ getDisputeNotices: jest.fn() }));

import { getServerSession } from "next-auth";
import { getNewPlayerState } from "@/lib/services/preview-mode";
import { NEW_PLAYER_MATCHES } from "@/lib/new-player";
import { getLastEvent } from "@/lib/services/club-home";
import { openClubIdOf } from "@/lib/services/open-club";
import { askedWhenJoining } from "@/lib/services/joining";
import CommandPage from "./page";

const played = (matchCount: number) =>
  jest.mocked(getNewPlayerState).mockResolvedValue({
    isNew: matchCount < NEW_PLAYER_MATCHES,
    hasPlayer: true,
    playerId: "riley",
    matchCount,
    matchesToRating: Math.max(0, NEW_PLAYER_MATCHES - matchCount),
    displayName: "Riley",
  });

async function openHome(params: { askedAbout?: string } = {}) {
  render(await CommandPage({ searchParams: Promise.resolve(params) }));
}

// The notices and the Guest email ask load inside Suspense, as async Server
// Components; React in the test warns about them, and they show nothing here.
const consoleError = console.error;
beforeAll(() => {
  jest.spyOn(console, "error").mockImplementation((msg, ...rest) => {
    if (String(msg).includes("is an async Client Component")) return;
    consoleError(msg, ...rest);
  });
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: "user-1", name: "Riley" } });
  jest.mocked(openClubIdOf).mockResolvedValue("founders-club");
  jest.mocked(getLastEvent).mockResolvedValue({
    name: "Holiday Cup",
    date: "2026-12-20T23:00:00.000Z",
    matchesPlayed: 1,
    leaderboard: [{ id: "riley", displayName: "Riley", rating: 1005, wins: 1, losses: 0, rank: 1, tied: false }],
  });
});

it("with no Matches: one button and what's to come, and none of the cards", async () => {
  played(0);
  await openHome();

  expect(screen.getByRole("link", { name: "Record your first Match" })).toBeInTheDocument();
  expect(screen.getByRole("region", { name: "What you'll get" })).toBeInTheDocument();
  for (const name of ["Rating", "Drivers", "Match history"]) {
    expect(screen.queryByText(`${name} card`)).not.toBeInTheDocument();
  }
  expect(getLastEvent).not.toHaveBeenCalled();
});

it("with 1 to 4 Matches: progress, the last Event in the open Club, and their Matches", async () => {
  played(3);
  await openHome();

  expect(screen.getByRole("region", { name: "Your Rating" })).toHaveTextContent("2 more Matches to your Rating");
  expect(screen.getByRole("region", { name: "Your last Event" })).toHaveTextContent("Holiday Cup");
  expect(getLastEvent).toHaveBeenCalledWith("club-source", "riley");
  expect(screen.getByText("Match history card")).toBeInTheDocument();
  expect(screen.queryByText("Rating card")).not.toBeInTheDocument();
  expect(screen.queryByText("Drivers card")).not.toBeInTheDocument();
});

it("with 1 to 4 Matches: their Matches come between the progress and the last Event (#142)", async () => {
  played(2);
  await openHome();

  const progress = screen.getByRole("region", { name: "Your Rating" });
  const matches = screen.getByText("Match history card");
  const event = screen.getByRole("region", { name: "Your last Event" });
  expect(progress.compareDocumentPosition(matches) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(matches.compareDocumentPosition(event) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it("with 5 or more Matches: Home as before, with no New Player parts", async () => {
  played(NEW_PLAYER_MATCHES);
  await openHome();

  for (const name of ["Rating", "Drivers", "Match history"]) {
    expect(screen.getByText(`${name} card`)).toBeInTheDocument();
  }
  // Today's Matches and Recorded for you are gone: their Matches are marked in Recent Matches (#140).
  expect(screen.queryByText("Editable Matches card")).not.toBeInTheDocument();
  // Disputes are notices at the top now (#141).
  expect(screen.queryByText("Disputes card")).not.toBeInTheDocument();
  expect(screen.queryByText("Recorded for you card")).not.toBeInTheDocument();
  expect(screen.queryByRole("region", { name: "Your Rating" })).not.toBeInTheDocument();
  expect(screen.queryByRole("region", { name: "What you'll get" })).not.toBeInTheDocument();
  expect(screen.queryByText(/example/i)).not.toBeInTheDocument();
  expect(getLastEvent).not.toHaveBeenCalled();
});

describe("after asking to add the Matches recorded for you when joining (#134)", () => {
  beforeEach(() => {
    played(NEW_PLAYER_MATCHES);
    jest.mocked(askedWhenJoining).mockResolvedValue(null);
  });

  it("starts with a done notice naming the Club and the Player asked about", async () => {
    jest.mocked(askedWhenJoining).mockResolvedValue({ clubName: "Harbour Picklers", name: "R. Quinn" });
    await openHome({ askedAbout: "p-quinn" });

    expect(askedWhenJoining).toHaveBeenCalledWith("user-1", "p-quinn");
    const notice = screen.getByRole("status");
    expect(notice).toHaveTextContent("You're in Harbour Picklers");
    expect(notice).toHaveTextContent("We asked its Admins about R. Quinn. If one approves, R. Quinn's Matches join yours.");
    expect(notice.compareDocumentPosition(screen.getByText("Rating card")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("closes", async () => {
    jest.mocked(askedWhenJoining).mockResolvedValue({ clubName: "Harbour Picklers", name: "R. Quinn" });
    await openHome({ askedAbout: "p-quinn" });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByText("You're in Harbour Picklers")).not.toBeInTheDocument();
  });

  it("shows nothing when there's no such request waiting", async () => {
    await openHome({ askedAbout: "p-someone" });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("isn't looked up on an ordinary visit", async () => {
    await openHome();
    expect(askedWhenJoining).not.toHaveBeenCalled();
  });
});
