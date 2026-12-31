/**
 * The Guest limit's count (#62): Matches a Guest recorded in a Club since the
 * start of that Club's Club Day, in the Club's own time zone. The database is
 * mocked.
 */

jest.mock("@/lib/db", () => ({ prisma: {} }));

import { prisma } from "@/lib/db";
import { GUEST_MATCHES_PER_CLUB_DAY, guestMatchesLeftToday } from "./guest-limit";

interface Recorded {
  id: string;
  enteredByUserId: string;
  clubId: string;
  createdAt: Date;
  voidedAt: Date | null;
  /** Set on a correction: the Match it replaces. */
  replacesMatchId: string | null;
  /** Taken back by its Recorder with Undo (#149): an undo_match in the audit log. */
  undone?: boolean;
}

let recorded: Recorded[];
const clubs: Record<string, { timeZone: string }> = {
  "west-club": { timeZone: "America/Los_Angeles" },
  "founders-club": { timeZone: "America/New_York" },
};

beforeEach(() => {
  recorded = [];
  Object.assign(prisma, {
    club: { findUnique: jest.fn(async ({ where }) => clubs[where.id] ?? null) },
    match: {
      count: jest.fn(async ({ where }) =>
        recorded.filter(
          (m) =>
            m.enteredByUserId === where.enteredByUserId &&
            m.clubId === where.clubId &&
            (where.voidedAt === null ? m.voidedAt === null : true) &&
            (where.replacesMatchId === null ? m.replacesMatchId === null : true) &&
            !(where.id?.notIn ?? []).includes(m.id) &&
            m.createdAt >= where.createdAt.gte,
        ).length,
      ),
    },
    auditEvent: {
      // The Guest's Undos since the start of the Club Day; an Undo is made after its Match.
      findMany: jest.fn(async ({ where }) =>
        where.actionType === "undo_match"
          ? recorded.filter((m) => m.undone && m.enteredByUserId === where.adminUserId && m.createdAt >= where.createdAt.gte).map((m) => ({ entityId: m.id }))
          : [],
      ),
    },
  });
});

const record = (at: string, extra: Partial<Recorded> = {}) =>
  recorded.push({ id: `m${recorded.length + 1}`, enteredByUserId: "u-guest", clubId: "west-club", createdAt: new Date(at), voidedAt: null, replacesMatchId: null, ...extra });

it("allows 3 a Club Day", () => {
  expect(GUEST_MATCHES_PER_CLUB_DAY).toBe(3);
});

it("counts down with each Match the Guest recorded today", async () => {
  record("2026-12-15T09:00:00-08:00");
  record("2026-12-15T10:00:00-08:00");
  expect(await guestMatchesLeftToday("u-guest", "west-club", new Date("2026-12-15T11:00:00-08:00"))).toBe(1);
  record("2026-12-15T10:30:00-08:00");
  expect(await guestMatchesLeftToday("u-guest", "west-club", new Date("2026-12-15T11:00:00-08:00"))).toBe(0);
});

it("starts the count again on a new Club Day", async () => {
  record("2026-12-15T20:00:00-08:00");
  record("2026-12-15T21:00:00-08:00");
  record("2026-12-15T23:59:00-08:00");
  expect(await guestMatchesLeftToday("u-guest", "west-club", new Date("2026-12-16T00:01:00-08:00"))).toBe(3);
});

it("uses the Club's own time zone, not New York's", async () => {
  // 10 pm on Dec 15 in Los Angeles is already Dec 16 in New York.
  record("2026-12-15T22:00:00-08:00");
  const justAfterMidnightInLosAngeles = new Date("2026-12-16T00:30:00-08:00");
  expect(await guestMatchesLeftToday("u-guest", "west-club", justAfterMidnightInLosAngeles)).toBe(3);
});

it("counts only this Guest's Matches in this Club", async () => {
  const today = "2026-12-15T09:00:00-08:00";
  record(today, { enteredByUserId: "u-someone-else" });
  record(today, { clubId: "founders-club" });
  record(today);
  expect(await guestMatchesLeftToday("u-guest", "west-club", new Date("2026-12-15T12:00:00-08:00"))).toBe(2);
});

it("counts a Match the Guest recorded and then Voided, so Voiding never frees a place", async () => {
  const today = "2026-12-15T09:00:00-08:00";
  record(today, { voidedAt: new Date(today) });
  record(today);
  expect(await guestMatchesLeftToday("u-guest", "west-club", new Date("2026-12-15T12:00:00-08:00"))).toBe(1);
});

it("doesn't count a Match its Recorder took back with Undo, so the fix can be saved (#149)", async () => {
  const today = "2026-12-15T09:00:00-08:00";
  record(today);
  record(today);
  record(today, { voidedAt: new Date(today), undone: true });
  expect(await guestMatchesLeftToday("u-guest", "west-club", new Date("2026-12-15T12:00:00-08:00"))).toBe(1);
});

it("doesn't count a correction, so correcting a Match never uses up another", async () => {
  const today = "2026-12-15T09:00:00-08:00";
  record(today, { voidedAt: new Date(today) });
  record(today, { replacesMatchId: "m-first" });
  expect(await guestMatchesLeftToday("u-guest", "west-club", new Date("2026-12-15T12:00:00-08:00"))).toBe(2);
});

it("never goes below none", async () => {
  for (let i = 0; i < 5; i++) record("2026-12-15T09:00:00-08:00");
  expect(await guestMatchesLeftToday("u-guest", "west-club", new Date("2026-12-15T12:00:00-08:00"))).toBe(0);
});
