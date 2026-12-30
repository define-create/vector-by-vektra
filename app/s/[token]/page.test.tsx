/**
 * The shared Matchup page (#131): it ends without a "Powered by" footer and
 * shows no app address. Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

jest.mock("next/navigation", () => ({ notFound: jest.fn() }));
jest.mock("@/lib/db", () => ({
  prisma: { matchupShare: { findUnique: jest.fn(), update: jest.fn() } },
}));

import { prisma } from "@/lib/db";
import SharePage from "./page";

beforeEach(() => {
  (prisma.matchupShare.findUnique as jest.Mock).mockResolvedValue({
    id: "share-1",
    snapshotJson: {
      probability: 0.64,
      moneyline: -178,
      ratingDiff: 42,
      volatility: "Low",
      momentum: "↑ Rising",
      minConfidence: 0.8,
      players: { p1Name: "Jo Lane", p2Name: "Kit Marsh", p3Name: "Lee Ortiz", p4Name: "Max Hale" },
    },
  });
  (prisma.matchupShare.update as jest.Mock).mockResolvedValue({});
});

it("has no Powered by footer and no app address", async () => {
  render(await SharePage({ params: Promise.resolve({ token: "tok-1" }) }));

  expect(screen.getByText("See your own stats — join Vector")).toBeInTheDocument();
  expect(screen.queryByText(/Powered by/)).not.toBeInTheDocument();
  expect(document.body).not.toHaveTextContent("vector.app");
});
