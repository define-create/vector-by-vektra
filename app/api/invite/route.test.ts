/**
 * Creating an Invite. A Guest can't (#60): a Claim needs someone vouching who
 * isn't a throwaway Account. The database is mocked. Every name is made up.
 */

import { NextRequest } from "next/server";

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/email", () => ({ sendInviteEmail: jest.fn() }));
jest.mock("@/lib/db", () => ({
  prisma: {
    player: { findUnique: jest.fn() },
    user: { findUnique: jest.fn() },
    matchParticipant: { findFirst: jest.fn(), count: jest.fn() },
    inviteToken: { create: jest.fn() },
    auditEvent: { create: jest.fn() },
  },
}));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { POST } from "./route";

const invite = () =>
  POST(
    new NextRequest("http://localhost/api/invite", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ playerId: "p-unclaimed" }),
    }),
  );

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: "u-sam", role: "user" } } as never);
  jest.mocked(prisma.player.findUnique).mockResolvedValue({
    id: "p-unclaimed",
    displayName: "Drew",
    userId: null,
    claimed: false,
    deletedAt: null,
  } as never);
  jest.mocked(prisma.matchParticipant.findFirst).mockResolvedValue({ id: "mp-1" } as never);
  jest.mocked(prisma.matchParticipant.count).mockResolvedValue(3 as never);
  jest.mocked(prisma.inviteToken.create).mockResolvedValue({ id: "inv-1" } as never);
});

it("is refused to a Guest, and nothing is made", async () => {
  jest.mocked(prisma.user.findUnique).mockResolvedValue({
    id: "u-sam",
    displayName: "Sam",
    guestSince: new Date("2026-12-20"),
    player: { id: "p-sam", displayName: "Sam" },
  } as never);

  const res = await invite();

  expect(res.status).toBe(403);
  expect(await res.json()).toEqual({ error: "A Guest can't send Invites until they add an email." });
  expect(prisma.inviteToken.create).not.toHaveBeenCalled();
});

it("is made for an Account with an email who played with the Player, as before", async () => {
  jest.mocked(prisma.user.findUnique).mockResolvedValue({
    id: "u-riley",
    displayName: "Riley",
    guestSince: null,
    player: { id: "p-riley", displayName: "Riley" },
  } as never);

  const res = await invite();

  expect(res.status).toBeLessThan(300);
  expect(prisma.inviteToken.create).toHaveBeenCalled();
});
