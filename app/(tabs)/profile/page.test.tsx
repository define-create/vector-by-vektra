/**
 * Profile offers a Guest "Add your email", the same flow as the Saved
 * screen's (#103); an Account with an email isn't offered it. Every name is
 * made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { fireEvent, render, screen, within } from "@testing-library/react";

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("next/navigation", () => ({ redirect: jest.fn(), useRouter: () => ({ refresh: jest.fn(), push: jest.fn() }) }));
jest.mock("next-auth/react", () => ({ signIn: jest.fn(), signOut: jest.fn(), useSession: () => ({ data: null, update: jest.fn() }) }));
jest.mock("@/lib/db", () => ({
  prisma: {
    user: { findUnique: jest.fn(async () => ({ displayName: "Sam" })) },
    player: { findFirst: jest.fn(async () => null) },
    clubMember: { count: jest.fn(async () => 0) },
    clubRole: { count: jest.fn(async () => 0) },
  },
}));
jest.mock("@/lib/services/open-club", () => ({ openClubOf: jest.fn(async () => ({ id: "no-club", name: null })) }));
jest.mock("@/lib/services/honours", () => ({ honoursHeldBy: jest.fn(async () => []) }));

import { getServerSession } from "next-auth";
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
