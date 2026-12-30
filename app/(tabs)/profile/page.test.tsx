/**
 * Profile offers a Guest "Add your email", the same flow as the Saved
 * screen's (#103); an Account with an email isn't offered it. It lists the
 * Badges the Player holds under "Your Badges" (#110). The name edit is
 * labelled Nickname (#128). Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { fireEvent, render, screen, within } from "@testing-library/react";

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
const mockRefresh = jest.fn();
jest.mock("next/navigation", () => ({ redirect: jest.fn(), useRouter: () => ({ refresh: mockRefresh, push: jest.fn() }) }));
const mockSignIn = jest.fn();
jest.mock("next-auth/react", () => ({
  signIn: (...args: unknown[]) => mockSignIn(...args),
  signOut: jest.fn(),
  useSession: () => ({ data: null, update: jest.fn() }),
}));
jest.mock("@/lib/db", () => ({
  prisma: {
    user: { findUnique: jest.fn(async () => ({ displayName: "Sam" })) },
    player: { findFirst: jest.fn(async () => null) },
    clubMember: { count: jest.fn(async () => 0) },
    clubRole: { count: jest.fn(async () => 0) },
  },
}));
jest.mock("@/lib/services/open-club", () => ({ openClubOf: jest.fn(async () => ({ id: "no-club", name: null })) }));
jest.mock("@/lib/services/honours", () => ({ badgesHeldBy: jest.fn(async () => []) }));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { badgesHeldBy } from "@/lib/services/honours";
import ProfilePage from "./page";

async function openProfile(user: { guest: boolean; email: string | null }) {
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: "user-1", name: "Sam", ...user } });
  render(await ProfilePage());
}

it("offers a Guest \"Add your email\", which opens the email form", async () => {
  await openProfile({ guest: true, email: null });

  expect(screen.getByText("None yet (Guest)")).toBeInTheDocument();
  expect(screen.getByText("Add your email to keep your Account if you lose your phone.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Add your email" }));

  const sheet = screen.getByRole("dialog", { name: "Add your email" });
  expect(within(sheet).getByRole("textbox", { name: "Email" })).toBeInTheDocument();
  expect(within(sheet).getByRole("button", { name: "Email me a code" })).toBeInTheDocument();
});

it("doesn't offer it to an Account with an email", async () => {
  await openProfile({ guest: false, email: "sam@example.com" });

  expect(screen.getByText("sam@example.com")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Add your email" })).not.toBeInTheDocument();
});

it("labels the Player's name Nickname, and its edit too (#128)", async () => {
  await openProfile({ guest: false, email: "sam@example.com" });

  expect(screen.getByText("Nickname")).toBeInTheDocument();
  expect(screen.queryByText(/display name/i)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Edit Nickname" }));
  expect(screen.getByRole("textbox", { name: "Nickname" })).toHaveValue("Sam");
});

it("offers no password to change (#97)", async () => {
  await openProfile({ guest: false, email: "sam@example.com" });

  expect(screen.queryByText("Change Password")).not.toBeInTheDocument();
  expect(screen.queryByPlaceholderText(/password/i)).not.toBeInTheDocument();
});

it("says the email is added, and shows Profile with it once that's closed", async () => {
  global.fetch = jest.fn(async (url: string) =>
    url === "/api/account/email/code"
      ? { ok: true, status: 200, json: async () => ({ ok: true }) }
      : { ok: true, status: 200, json: async () => ({ message: "Your email is added.", signInToken: "t" }) },
  ) as unknown as typeof fetch;
  mockSignIn.mockResolvedValue({ ok: true, error: undefined });
  await openProfile({ guest: true, email: null });

  fireEvent.click(screen.getByRole("button", { name: "Add your email" }));
  const sheet = screen.getByRole("dialog", { name: "Add your email" });
  fireEvent.change(within(sheet).getByRole("textbox", { name: "Email" }), { target: { value: "sam@example.com" } });
  fireEvent.click(within(sheet).getByRole("button", { name: "Email me a code" }));
  fireEvent.change(await within(sheet).findByRole("textbox", { name: "Digit 1" }), { target: { value: "123456" } });

  expect(await screen.findByText("Your email is added.")).toBeInTheDocument();
  expect(mockRefresh).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Done" }));
  expect(mockRefresh).toHaveBeenCalled();
});

it("lists the Badges the Player holds under Your Badges (#110)", async () => {
  jest.mocked(prisma.player.findFirst).mockResolvedValueOnce({ id: "p-sam", displayName: "Sam", optOutPredictions: false } as never);
  jest.mocked(badgesHeldBy).mockResolvedValueOnce([
    { givenId: "g-1", id: "honour_good_sport", kind: "honour", name: "Good Sport", description: "Plays the right way.", clubName: "River Smashers", note: null, chosen: false },
  ]);
  await openProfile({ guest: false, email: "sam@example.com" });

  const yours = screen.getByRole("list", { name: "Your Badges" });
  expect(within(yours).getByRole("img", { name: "Good Sport" })).toBeInTheDocument();
  expect(yours).toHaveTextContent("River Smashers");
  expect(screen.queryByText("Your Honours")).not.toBeInTheDocument();
});
