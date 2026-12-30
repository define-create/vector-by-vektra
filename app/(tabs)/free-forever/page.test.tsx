/**
 * The Free forever page (#89): what will always be free, linked from Profile,
 * for signed-in Accounts only. The data is in memory. Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

const redirect = jest.fn((to: string) => {
  throw new Error(`redirect:${to}`);
});
jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }),
  redirect: (to: string) => redirect(to),
}));
jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("next-auth/react", () => ({ signOut: jest.fn(), useSession: () => ({ data: null }) }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/db", () => ({ prisma: {} }));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { fakePrisma } from "@/lib/testing/fake-prisma";
import FreeForeverPage from "./page";
import ProfilePage from "../profile/page";

const fake = fakePrisma();

beforeEach(() => {
  Object.assign(prisma, fake.reset());
  fake.db.user.push({ id: "u-avery", displayName: "Avery", handle: "avery", openClubId: null, vectorTeamSince: null });
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: "u-avery", email: "avery@example.test" } } as never);
});

it("lists everything that will always be free", async () => {
  render(await FreeForeverPage());

  expect(screen.getByRole("heading", { name: "Free forever" })).toBeInTheDocument();
  for (const item of [
    "Recording your Matches",
    "Your Rating and Trajectory",
    "Leaderboards, Events and Podiums",
    "Projections that include you",
    "Disputes and Claims",
    "Sharing",
    "Exporting your history",
    "Achievements you earn",
    "The Leaderboard of any Season your Club runs",
  ]) {
    expect(screen.getByText(item)).toBeInTheDocument();
  }
  expect(screen.getAllByRole("listitem")).toHaveLength(9);
  expect(screen.queryByText(/\$|price/i)).not.toBeInTheDocument();
});

it("needs a session, like Profile", async () => {
  jest.mocked(getServerSession).mockResolvedValue(null);

  await expect(FreeForeverPage()).rejects.toThrow("redirect:/start");
});

it("is linked from Profile", async () => {
  render(await ProfilePage());

  expect(screen.getByRole("link", { name: "Free forever" })).toHaveAttribute("href", "/free-forever");
  // Beside "Send feedback", moved here from the header (#114).
  expect(screen.getByRole("button", { name: "Send feedback" })).toBeInTheDocument();
});
