/**
 * @jest-environment node
 *
 * GET /api/events marks the Matches with an open Dispute, for their Players
 * and Recorder only (#47). The Event's data itself is shared and cached.
 */

jest.mock("next-auth", () => ({ getServerSession: jest.fn().mockResolvedValue({ user: { id: "user-me" } }) }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/services/events", () => ({
  getEventData: jest.fn().mockResolvedValue({ leaderboard: [], matches: [{ id: "m1" }, { id: "m2" }] }),
}));
jest.mock("@/lib/db", () => ({ prisma: { dispute: { findMany: jest.fn() }, user: { findUnique: jest.fn(async () => ({ openClubId: null, vectorTeamSince: null, player: { deletedAt: null, clubMemberships: [{ clubId: "founders-club" }] }, clubRoles: [] })) } } }));

import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { GET } from "./route";

it("marks only what this Account may know about", async () => {
  jest.mocked(prisma.dispute.findMany).mockResolvedValue([{ matchId: "m1" }, { matchId: "elsewhere" }] as never);

  const res = await GET(new NextRequest("http://localhost/api/events?tag=Tuesday%20Ladder"));

  expect((await res.json()).matches).toEqual([
    { id: "m1", disputed: true },
    { id: "m2", disputed: false },
  ]);
  expect(prisma.dispute.findMany).toHaveBeenCalledWith({
    where: {
      status: "open",
      match: {
        voidedAt: null,
        OR: [
          { participants: { some: { player: { userId: "user-me", deletedAt: null } } } },
          { enteredByUserId: "user-me" },
        ],
      },
    },
    select: { matchId: true },
  });
});
