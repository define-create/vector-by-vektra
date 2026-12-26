/**
 * @jest-environment node
 *
 * Projections between any Players are for everyone (#88): an Account on the
 * free plan gets one for a Player it has never faced. The data is in memory.
 * Every name is made up.
 */

import { NextRequest } from "next/server";

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/db", () => ({ prisma: {} }));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { fakePrisma } from "@/lib/testing/fake-prisma";
import { GET } from "./route";

const CLUB = "club-harbour";
const fake = fakePrisma();

const ask = (playerId: string) =>
  GET(new NextRequest(`http://localhost/api/matchups/${playerId}`), { params: Promise.resolve({ playerId }) });

function player(id: string, name: string, userId: string | null) {
  fake.db.player.push({
    id, userId, displayName: name, deletedAt: null, rating: 1000, ratingConfidence: 0.5, ratingVolatility: 0.1,
  });
}

beforeEach(() => {
  Object.assign(prisma, fake.reset());
  fake.db.club.push({ id: CLUB, name: "Harbour Paddlers", createdAt: new Date("2026-11-01"), closedAt: null, deletedAt: null });
  fake.db.user.push({ id: "u-avery", displayName: "Avery", handle: "avery", openClubId: CLUB, plan: "free", vectorTeamSince: null });
  player("p-avery", "Avery", "u-avery");
  player("p-quinn", "Quinn", null);
  fake.db.clubMember.push({ id: "cm-avery", clubId: CLUB, playerId: "p-avery", leftAt: null });
  fake.db.clubMember.push({ id: "cm-quinn", clubId: CLUB, playerId: "p-quinn", leftAt: null });
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: "u-avery" } } as never);
});

it("gives an Account on the free plan a Projection for a Player it has never faced", async () => {
  const res = await ask("p-quinn");

  expect(res.status).toBe(200);
  const body = await res.json();
  expect(body.player).toMatchObject({ id: "p-quinn", displayName: "Quinn" });
  expect(body.h2h).toEqual({ wins: 0, losses: 0 });
  expect(body.winProbability).toBeCloseTo(0.5);
});
