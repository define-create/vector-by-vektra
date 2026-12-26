/**
 * The Matchup page for an Account with no Player (#104): its "Enter a match
 * first" message leads somewhere. Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen } from "@testing-library/react";

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("next/navigation", () => ({ redirect: jest.fn() }));
jest.mock("@/lib/db", () => ({ prisma: {} }));
jest.mock("@/lib/services/open-club", () => ({ openClubIdOf: jest.fn(async () => "founders-club") }));
jest.mock("@/lib/screen-data/database", () => ({
  databaseSourceFor: jest.fn(() => ({ playerOfAccount: jest.fn(async () => null) })),
}));
jest.mock("@/lib/services/pickers", () => ({ recentOpponents: jest.fn() }));
jest.mock("@/components/matchups/MatchupsClient", () => ({ __esModule: true, default: () => <div>matchups</div> }));

import { getServerSession } from "next-auth";
import MatchupsPage from "./page";

it("with no Player: a Record a Match button and the get-your-history link", async () => {
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: "user-1", name: "Quinn" } });
  render(await MatchupsPage({ searchParams: Promise.resolve({}) }));

  expect(screen.getByText("No Matches yet. Enter a Match first.")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Record a Match" })).toHaveAttribute("href", "/enter");
  expect(screen.getByRole("link", { name: "Already played here? Get your history" })).toHaveAttribute("href", "/setup");
});
