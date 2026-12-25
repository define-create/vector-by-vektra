/**
 * POST /api/admin/tags: renaming a Tag renames its Event, and renaming onto
 * another Event merges the two (#36). Every name is made up.
 */

import { NextRequest } from "next/server";

jest.mock("next/cache", () => ({ revalidateTag: jest.fn() }));
jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/services/audit", () => ({ writeAuditEvent: jest.fn().mockResolvedValue(undefined) }));
jest.mock("@/lib/db", () => ({ prisma: { $transaction: jest.fn() } }));

import { revalidateTag } from "next/cache";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { clubRoleTable, openClubTable, withAccountReads } from "@/lib/testing/club-role-table";

// The Admin holds the Founders Club's Admin role (#77); everyone else holds none.
beforeEach(() => Object.assign(prisma, { clubRole: clubRoleTable([{ userId: "admin", role: "admin" }]), club: openClubTable(), user: withAccountReads(prisma.user) }));
import { writeAuditEvent } from "@/lib/services/audit";
import { fakeEvents, type FakeEvent } from "@/lib/services/fake-events";
import { POST } from "./route";

const SOCIAL: FakeEvent = { id: "e1", name: "Sat Social", nameKey: "sat social", createdByUserId: "user-1" };
const LADDER: FakeEvent = { id: "e2", name: "Tuesday Ladder", nameKey: "tuesday ladder", createdByUserId: "user-2" };

let events: ReturnType<typeof fakeEvents>;
let match: { findFirst: jest.Mock; updateMany: jest.Mock };
let rosterEntry: { findMany: jest.Mock; updateMany: jest.Mock };

function setup(...rows: FakeEvent[]) {
  events = fakeEvents(rows.map((r) => ({ ...r })));
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: "admin", role: "admin" } } as never);
  match = { findFirst: jest.fn().mockResolvedValue(null), updateMany: jest.fn().mockResolvedValue({ count: 3 }) };
  rosterEntry = { findMany: jest.fn().mockResolvedValue([]), updateMany: jest.fn() };
  setup(SOCIAL, LADDER);
  jest.mocked(prisma.$transaction).mockImplementation((async (fn: (tx: unknown) => unknown) =>
    fn({ event: events.table, match, rosterEntry })) as never);
});

async function rename(from: string, to: string) {
  const res = await POST(
    new NextRequest("http://localhost/api/admin/tags", { method: "POST", body: JSON.stringify({ from, to }) }),
  );
  return { status: res.status, body: await res.json() };
}

it("renames the Event and the Tag on its Matches", async () => {
  const { status, body } = await rename("Sat Social", "Saturday  Social");

  expect(status).toBe(200);
  expect(body).toEqual({ ok: true, name: "Saturday Social", matchesUpdated: 3, merged: false });
  expect(events.rows).toEqual([{ ...SOCIAL, name: "Saturday Social", nameKey: "saturday social" }, LADDER]);
  expect(match.updateMany).toHaveBeenCalledWith({
    where: { clubId: "founders-club", tag: { in: ["Sat Social"] }, voidedAt: null },
    data: { tag: "Saturday Social" },
  });
});

it("merges into an existing Event under its own spelling, and audits it", async () => {
  const { body } = await rename("Sat Social", "tuesday ladder");

  expect(body).toMatchObject({ name: "Tuesday Ladder", merged: true });
  expect(events.rows).toEqual([LADDER]);
  expect(match.updateMany.mock.calls[0][0].data).toEqual({ tag: "Tuesday Ladder" });
  expect(writeAuditEvent).toHaveBeenCalledWith(
    expect.objectContaining({
      actionType: "rename_tag",
      metadata: { from: "Sat Social", to: "Tuesday Ladder", matchesUpdated: 3, merged: true },
    }),
    prisma,
  );
});

it("merges the Rosters, leaving behind Players the other Event already has", async () => {
  rosterEntry.findMany.mockResolvedValue([{ eventId: "e2", playerId: "p1" }]);
  await rename("Sat Social", "Tuesday Ladder");

  expect(rosterEntry.updateMany).toHaveBeenCalledWith({
    where: { eventId: "e1", playerId: { notIn: ["p1"] } },
    data: { eventId: "e2" },
  });
  // Moved before the Event and what's left of its Roster are deleted.
  expect(rosterEntry.updateMany.mock.invocationCallOrder[0]).toBeLessThan(
    events.table.delete.mock.invocationCallOrder[0],
  );
});

it("keeps the Roster where it is when the Event is only renamed", async () => {
  await rename("Sat Social", "Saturday Social");
  expect(rosterEntry.updateMany).not.toHaveBeenCalled();
});

it("changes only the spelling when both names share a key, bringing in a stray spelling", async () => {
  const { body } = await rename("sat social", "SAT Social");

  expect(body).toMatchObject({ name: "SAT Social", merged: false });
  expect(events.rows).toEqual([{ ...SOCIAL, name: "SAT Social" }, LADDER]);
  expect(match.updateMany.mock.calls[0][0].where.tag).toEqual({ in: ["sat social", "Sat Social"] });
});

it("makes the missing Event for a Tag saved without one, started by its first Match", async () => {
  setup(LADDER);
  const createdAt = new Date("2026-01-05T12:00:00.000Z");
  match.findFirst.mockResolvedValue({ enteredByUserId: "user-9", createdAt });

  await rename("Sat Social", "Saturday Social");

  expect(events.rows[1]).toMatchObject({
    name: "Saturday Social",
    nameKey: "saturday social",
    createdByUserId: "user-9",
    createdAt,
  });
});

it("creates nothing for a Tag that isn't used", async () => {
  match.updateMany.mockResolvedValue({ count: 0 });

  expect((await rename("No Such Tag", "Anything")).body.matchesUpdated).toBe(0);
  expect(events.rows).toEqual([SOCIAL, LADDER]);
});

it("refreshes the cached Event and home screens", async () => {
  await rename("Sat Social", "Saturday Social");

  expect(jest.mocked(revalidateTag).mock.calls.map((c) => c[0])).toEqual(["event", "command-data"]);
});

it("is for Admins only", async () => {
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: "u", role: "user" } } as never);

  expect((await rename("Sat Social", "X")).status).toBe(403);
  expect(prisma.$transaction).not.toHaveBeenCalled();
});

describe("Tags belong to a Club (#81)", () => {
  const HARBOUR: FakeEvent = { id: "e3", name: "Harbour Cup", nameKey: "harbour cup", createdByUserId: "user-3", clubId: "club-harbour" };

  it("refuses renaming onto a name another Club's Event has, and changes nothing", async () => {
    setup(SOCIAL, LADDER, HARBOUR);
    expect(await rename("Sat Social", "harbour cup")).toEqual({
      status: 409,
      body: { error: "tag_taken", message: "Another Club already has an Event called “harbour cup”. Choose another name." },
    });
    expect(match.updateMany).not.toHaveBeenCalled();
    expect(events.rows.map((e) => e.name)).toEqual(["Sat Social", "Tuesday Ladder", "Harbour Cup"]);
  });

  it("renames only this Club's Matches, and leaves another Club's Event alone", async () => {
    setup(SOCIAL, LADDER, HARBOUR);
    await rename("Harbour Cup", "Harbour Open");
    expect(match.updateMany.mock.calls[0][0].where.clubId).toBe("founders-club");
    expect(events.rows[2]).toEqual(HARBOUR);
  });
});
