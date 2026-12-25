// For tests only: the Club roles table (#77) for route tests that mock the
// Prisma client by hand. The Accounts listed hold those roles; the Club is the
// Founders Club unless another is given. Push to or empty the array to change
// who holds what.
//
//   const roles = [{ userId: "admin-1", role: "admin" as const }];
//   Object.assign(prisma, { clubRole: clubRoleTable(roles) });

import { FOUNDERS_CLUB_ID } from "@/lib/clubs";
import type { ClubRoleKind } from "@/lib/services/club-roles";

export interface HeldRole {
  userId: string;
  role: ClubRoleKind;
  clubId?: string;
}

type Condition = string | { in?: string[] } | undefined;

const meets = (value: string, condition: Condition) =>
  condition === undefined || (typeof condition === "string" ? value === condition : (condition.in ?? []).includes(value));

export function clubRoleTable(roles: HeldRole[]) {
  const matching = (where: { clubId?: Condition; userId?: Condition; role?: Condition } = {}) =>
    roles
      .map((r) => ({ ...r, clubId: r.clubId ?? FOUNDERS_CLUB_ID }))
      .filter((r) => meets(r.clubId, where.clubId) && meets(r.userId, where.userId) && meets(r.role, where.role));
  return {
    count: jest.fn(async ({ where }: { where?: Parameters<typeof matching>[0] } = {}) => matching(where).length),
    findMany: jest.fn(async ({ where }: { where?: Parameters<typeof matching>[0] } = {}) =>
      matching(where).map((r) => ({ ...r, user: { email: `${r.userId}@example.test`, guestSince: null } })),
    ),
  };
}

/** An Account as the open Club reads it: a Member of the Founders Club who hasn't chosen a Club. */
export const FOUNDERS_MEMBER = {
  openClubId: null,
  vectorTeamSince: null,
  player: { deletedAt: null, clubMemberships: [{ clubId: FOUNDERS_CLUB_ID }] },
  clubRoles: [],
};

/**
 * The Account reads behind the open Club and the Vector Team (#78), for route
 * tests that mock the Prisma client by hand: everyone is a Member of the
 * Founders Club, which is open, and nobody is on the Vector Team. A test's
 * own user.findUnique is kept.
 *
 *   Object.assign(prisma, { clubRole: clubRoleTable(roles), user: withAccountReads(prisma.user) });
 */
export function withAccountReads<T extends object>(user?: T): T & { findUnique: jest.Mock } {
  const existing = (user as { findUnique?: jest.Mock } | undefined)?.findUnique;
  return { ...(user as T), findUnique: existing ?? jest.fn(async () => FOUNDERS_MEMBER) };
}

/**
 * The Club table as an Admin's open Club reads it (#85): every Club is open,
 * in New York, and none is closed. Pass `closedAt` to close them all.
 *
 *   Object.assign(prisma, { club: openClubTable(), user: withAccountReads(prisma.user) });
 */
export function openClubTable(closedAt: Date | null = null) {
  return { findUnique: jest.fn(async () => ({ name: "Founders Club", timeZone: "America/New_York", closedAt })) };
}

/**
 * A user.findUnique that answers the open Club's Account read (the one that
 * selects clubRoles) with `account`, a Founders Member unless given, and
 * passes every other read to `rest`, the test's own mock (#83).
 *
 *   const findUser = prisma.user.findUnique as jest.Mock;
 *   beforeEach(() => Object.assign(prisma.user, { findUnique: withOpenClubRead(findUser) }));
 */
export function withOpenClubRead(rest: jest.Mock, account: object = FOUNDERS_MEMBER): jest.Mock {
  return jest.fn(async (args?: { select?: { clubRoles?: unknown } }) => (args?.select?.clubRoles ? account : rest(args)));
}

/**
 * The Player reads behind an Admin's Club checks (#79), for route tests that
 * mock the Prisma client by hand: every Player is a Member of the Founders
 * Club, unless `clubs` names the one they're in instead. A test's own
 * player reads are kept.
 *
 *   Object.assign(prisma, { player: withClubMembers(prisma.player, { "p-elsewhere": "club-harbour" }) });
 */
export function withClubMembers<T extends object>(player?: T, clubs: Record<string, string> = {}): T & { count: jest.Mock } {
  type Where = { id?: { in?: string[] }; clubMemberships?: { some?: { clubId?: string } } };
  return {
    ...(player as T),
    count: jest.fn(async ({ where }: { where?: Where } = {}) => {
      const clubId = where?.clubMemberships?.some?.clubId;
      return (where?.id?.in ?? []).filter((id) => (clubs[id] ?? FOUNDERS_CLUB_ID) === clubId).length;
    }),
  };
}
