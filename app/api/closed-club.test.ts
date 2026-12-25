/**
 * @jest-environment node
 *
 * A closed Club is read-only (#85): every route that would record or change
 * something in it refuses with the same answer, and nothing is written. Its
 * Members can still leave, and its Admins remove them or delete it: those
 * have their own tests. Made-up ids only.
 */

import { NextRequest } from "next/server";

jest.mock("next-auth", () => ({ getServerSession: jest.fn(async () => ({ user: { id: "u-alex" } })) }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("next/cache", () => ({ revalidateTag: jest.fn(), unstable_cache: (fn: unknown) => fn }));
jest.mock("@/lib/rate-limit", () => ({}));
jest.mock("@/lib/services/recompute", () => ({ runRecompute: jest.fn() }));
jest.mock("@/lib/admin-access", () => ({
  signedInAdmin: jest.fn(async () => ({ userId: "u-alex", clubId: "club-harbour", vectorTeam: false, closed: true })),
  playersInClub: jest.fn(async () => true),
}));
jest.mock("@/lib/services/open-club", () => ({
  openClubIdOf: jest.fn(async () => "club-harbour"),
  openClubOf: jest.fn(async () => ({ id: "club-harbour", name: "Harbour Paddlers", timeZone: "America/New_York", closed: true })),
  mayRecordForOthers: jest.fn(async () => true),
}));

const CLOSED_AT = new Date("2026-12-20T12:00:00.000Z");
const writes = ["create", "createMany", "update", "updateMany", "upsert", "delete", "deleteMany"] as const;
const table = (reads: Record<string, unknown> = {}) => ({
  findUnique: jest.fn(async () => null),
  findFirst: jest.fn(async () => null),
  findMany: jest.fn(async () => []),
  count: jest.fn(async () => 1),
  ...Object.fromEntries(writes.map((w) => [w, jest.fn()])),
  ...reads,
});

jest.mock("@/lib/db", () => ({ prisma: {} }));
import { prisma } from "@/lib/db";

import { CLOSED_CLUB_MESSAGE } from "@/lib/services/closed-club-reply";
import { POST as record } from "./matches/route";
import { POST as check } from "./matches/check/route";
import { PATCH as editOwn } from "./matches/[id]/route";
import { POST as dispute } from "./matches/[id]/dispute/route";
import { POST as accept } from "./disputes/[id]/accept/route";
import { POST as addEvent, DELETE as deleteEvent } from "./events/route";
import { POST as moveEvent } from "./events/move/route";
import { POST as addToRoster, DELETE as takeFromRoster } from "./events/roster/route";
import { POST as replaceLink } from "./admin/club/join-link/route";
import { PATCH as rename } from "./admin/club/route";
import { POST as settle } from "./admin/disputes/[id]/settle/route";
import { POST as adminEdit } from "./admin/matches/[id]/edit/route";
import { POST as voidMatch } from "./admin/matches/[id]/void/route";
import { POST as giveRole, DELETE as removeRole } from "./admin/roles/route";
import { POST as renameTag } from "./admin/tags/route";

const req = (method: string, body?: unknown, query = "") =>
  new NextRequest(`http://localhost/api/x${query}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
const params = { params: Promise.resolve({ id: "m-1" }) };
const aMatch = {
  team1: [{ me: true }, { playerId: "p-blake" }],
  team2: [{ playerId: "p-casey" }, { playerId: "p-drew" }],
  score: { team1: 11, team2: 9 },
};

beforeEach(() => {
  Object.assign(prisma, {
    user: table({ findUnique: jest.fn(async () => ({ id: "u-alex", displayName: "Alex", guestSince: null, player: { id: "p-alex", deletedAt: null } })) }),
    club: table({ findUnique: jest.fn(async () => ({ closedAt: CLOSED_AT })) }),
    match: table({
      findUnique: jest.fn(async () => ({
        id: "m-1", clubId: "club-harbour", enteredByUserId: "u-alex", voidedAt: null, createdAt: new Date(),
        club: { name: "Harbour Paddlers", closedAt: CLOSED_AT }, disputes: [], participants: [], games: [],
      })),
    }),
    dispute: table({
      findUnique: jest.fn(async () => ({
        id: "d-1", matchId: "m-1",
        match: { enteredByUserId: "u-alex", createdAt: new Date(), clubId: "club-harbour", club: { closedAt: CLOSED_AT } },
      })),
    }),
    player: table(),
    event: table(),
    rosterEntry: table(),
    clubRole: table(),
    clubMember: table(),
    auditEvent: table(),
    $transaction: jest.fn(),
  });
});

const ROUTES: [string, () => Promise<Response>][] = [
  ["recording Matches", () => record(req("POST", { matches: [aMatch] }))],
  ["checking Matches before recording", () => check(req("POST", { matches: [aMatch] }))],
  ["the Recorder's edit", () => editOwn(req("PATCH", { tag: "Ladder" }), params)],
  ["raising a Dispute", () => dispute(req("POST", aMatch), params)],
  ["the Recorder accepting a Dispute", () => accept(req("POST", {}), params)],
  ["making an Event", () => addEvent(req("POST", { name: "Ladder" }))],
  ["deleting an Event", () => deleteEvent(req("DELETE", undefined, "?name=Ladder"))],
  ["moving Matches between Events", () => moveEvent(req("POST", { from: "Ladder", to: null }))],
  ["adding to a Roster", () => addToRoster(req("POST", { event: "Ladder", playerIds: ["p-blake"] }))],
  ["taking someone off a Roster", () => takeFromRoster(req("DELETE", undefined, "?event=Ladder&playerId=p-blake"))],
  ["replacing the join link", () => replaceLink()],
  ["renaming the Club", () => rename(req("PATCH", { name: "Harbour" }))],
  ["an Admin settling a Dispute", () => settle(req("POST", { outcome: "reject" }), params)],
  ["an Admin editing a Match", () => adminEdit(req("POST", {}), params)],
  ["voiding a Match", () => voidMatch(req("POST"), params)],
  ["giving a role", () => giveRole(req("POST", { userId: "u-blake", role: "scorekeeper" }))],
  ["removing a role", () => removeRole(req("DELETE", undefined, "?userId=u-blake&role=scorekeeper"))],
  ["renaming an Event", () => renameTag(req("POST", { from: "Ladder", to: "League" }))],
];

it.each(ROUTES)("refuses %s", async (_, call) => {
  const res = await call();
  expect(res.status).toBe(409);
  expect(await res.json()).toEqual({ error: "club_closed", message: CLOSED_CLUB_MESSAGE });

  const db = prisma as unknown as Record<string, Record<string, jest.Mock>>;
  for (const [name, t] of Object.entries(db)) {
    if (typeof t !== "object") continue;
    for (const w of writes) expect([name, w, t[w]?.mock.calls.length ?? 0]).toEqual([name, w, 0]);
  }
  expect(prisma.$transaction).not.toHaveBeenCalled();
});
