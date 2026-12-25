/**
 * Unit tests for findOrCreateShadowPlayer: a typed name becomes the Club's
 * Unclaimed Player of that name, or a new Member of the Club (#80).
 *
 * The function accepts a Prisma client as a parameter, so a mock object is
 * passed directly. Every name is made up.
 */

import { findOrCreateShadowPlayer, WhichPlayer } from "./players";

const SHADOW = {
  id: "player-1",
  displayName: "Almir",
  userId: null,
  claimed: false,
  trustTier: "unverified" as const,
  rating: 1000,
  createdAt: new Date("2025-01-01"),
  deletedAt: null,
};

function makePrisma(found: object[]) {
  const findMany = jest.fn().mockResolvedValue(found);
  const create = jest.fn(async ({ data }) => ({ ...SHADOW, id: "player-new", ...data }));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { prisma: { player: { findMany, create } } as any, findMany, create };
}

it("uses the Club's Unclaimed Player of that name", async () => {
  const { prisma, create } = makePrisma([SHADOW]);
  expect(await findOrCreateShadowPlayer("Almir", prisma, "club-harbour")).toBe(SHADOW);
  expect(create).not.toHaveBeenCalled();
});

it("looks only among the Club's current Members, ignoring case and extra spaces", async () => {
  const { prisma, findMany } = makePrisma([SHADOW]);
  await findOrCreateShadowPlayer("  almir  ", prisma, "club-harbour");
  expect(findMany.mock.calls[0][0].where).toEqual({
    displayName: { equals: "almir", mode: "insensitive" },
    userId: null,
    claimed: false,
    deletedAt: null,
    clubMemberships: { some: { clubId: "club-harbour", leftAt: null } },
  });
});

it("makes a new Unclaimed Player, a Member of the Club, when the Club has none", async () => {
  const { prisma, create } = makePrisma([]);
  const result = await findOrCreateShadowPlayer("Almir", prisma, "club-harbour");
  expect(result.id).toBe("player-new");
  expect(create).toHaveBeenCalledWith({
    data: {
      displayName: "Almir",
      userId: null,
      claimed: false,
      trustTier: "unverified",
      rating: 1000,
      clubMemberships: { create: { clubId: "club-harbour" } },
    },
  });
});

it("asks which one when the Club has two, and makes nobody", async () => {
  const { prisma, create } = makePrisma([SHADOW, { ...SHADOW, id: "player-2", displayName: "almir" }]);
  const asked = findOrCreateShadowPlayer("ALMIR", prisma, "club-harbour");
  await expect(asked).rejects.toBeInstanceOf(WhichPlayer);
  await expect(asked).rejects.toThrow("Which Almir? More than one Player in this Club has that name: choose one");
  expect(create).not.toHaveBeenCalled();
});
