/**
 * The Invite page (#67). It stays public: a newcomer sees whose history it is
 * and gets in with one tap, as a Guest, with no email or password. A phone
 * whose Guest still works signs back in first. An unknown, used or expired
 * Invite says so and says to ask for a new one. Every name is made up.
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

let cookieNames: string[] = [];
jest.mock("next/headers", () => ({
  cookies: async () => ({ has: (name: string) => cookieNames.includes(name) }),
}));
jest.mock("next-auth/react", () => ({ signIn: jest.fn() }));
jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/db", () => ({
  prisma: {
    inviteToken: { findUnique: jest.fn() },
    club: { findUnique: jest.fn() },
    clubMember: { findUnique: jest.fn() },
    user: { findUnique: jest.fn() },
    matchParticipant: { count: jest.fn(), findMany: jest.fn() },
  },
}));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import InvitePage from "./page";

const TOKEN = "tok-1";

function anInvite(extra: Record<string, unknown> = {}) {
  return {
    id: "inv-1",
    playerId: "p-jo",
    invitedByUserId: "u-kit",
    expiresAt: new Date(Date.now() + 86_400_000),
    claimedAt: null,
    player: { id: "p-jo", displayName: "Jo Lane", rating: 1000, winPct: 0.5, userId: null, claimed: false, deletedAt: null },
    invitedBy: { id: "u-kit", displayName: "Kit Marsh" },
    ...extra,
  };
}

async function open() {
  render(await InvitePage({ params: Promise.resolve({ token: TOKEN }) }));
}

beforeEach(() => {
  jest.clearAllMocks();
  cookieNames = [];
  jest.mocked(getServerSession).mockResolvedValue(null);
  jest.mocked(prisma.inviteToken.findUnique).mockResolvedValue(anInvite() as never);
  jest.mocked(prisma.club.findUnique).mockResolvedValue({ deletedAt: null, mergedIntoId: null } as never);
  jest.mocked(prisma.clubMember.findUnique).mockResolvedValue({ leftAt: null } as never);
  jest.mocked(prisma.user.findUnique).mockResolvedValue(null);
  jest.mocked(prisma.matchParticipant.count).mockResolvedValue(4 as never);
  jest.mocked(prisma.matchParticipant.findMany).mockResolvedValue([]);
});

describe("signed out", () => {
  it("offers to get in as the Invite's Player with one tap, with no email or password", async () => {
    await open();

    expect(screen.getByRole("button", { name: "This is me — see my history →" })).toBeInTheDocument();
    expect(screen.getByText(/No email or password needed/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in →" })).toHaveAttribute("href", `/sign-in?inviteToken=${TOKEN}`);
    expect(screen.queryByRole("link", { name: /Create account/ })).not.toBeInTheDocument();
  });

  it("signs a phone's Guest back in first, so it doesn't become a second Guest", async () => {
    cookieNames = ["vector_guest"];

    await expect(open()).rejects.toThrow(`redirect:/sign-in/guest?next=${encodeURIComponent(`/invite/${TOKEN}`)}`);
  });
});

describe("an Invite that can't be used", () => {
  it("says an unknown link doesn't work", async () => {
    jest.mocked(prisma.inviteToken.findUnique).mockResolvedValue(null);

    await open();

    expect(screen.getByText("This Invite link doesn't work. Ask whoever sent it for a new one.")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("says one doesn't work when its Club was deleted, or its Player removed from the Club", async () => {
    jest.mocked(prisma.club.findUnique).mockResolvedValueOnce({ deletedAt: new Date(), mergedIntoId: null } as never);
    await open();
    expect(screen.getByText("This Invite link doesn't work. Ask whoever sent it for a new one.")).toBeInTheDocument();

    jest.mocked(prisma.clubMember.findUnique).mockResolvedValueOnce({ leftAt: new Date() } as never);
    await open();
    expect(screen.getAllByText("This Invite link doesn't work. Ask whoever sent it for a new one.")).toHaveLength(2);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("says a used one was used, and who to ask", async () => {
    jest.mocked(prisma.inviteToken.findUnique).mockResolvedValue(anInvite({ claimedAt: new Date() }) as never);

    await open();

    expect(screen.getByText("This Invite has already been used. Ask Kit Marsh for a new one.")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("says an older Invite was used once its Player has been claimed", async () => {
    jest.mocked(prisma.inviteToken.findUnique).mockResolvedValue(
      anInvite({ player: { ...anInvite().player, userId: "u-jo", claimed: true } }) as never,
    );

    await open();

    expect(screen.getByText("This Invite has already been used. Ask Kit Marsh for a new one.")).toBeInTheDocument();
  });

  it("says an expired one expired, and who to ask", async () => {
    jest.mocked(prisma.inviteToken.findUnique).mockResolvedValue(anInvite({ expiresAt: new Date(Date.now() - 1000) }) as never);

    await open();

    expect(screen.getByText("This Invite has expired. Ask Kit Marsh for a new one.")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
