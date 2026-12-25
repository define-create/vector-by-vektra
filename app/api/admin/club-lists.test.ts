/**
 * The Admin screens' lists show only the open Club (#79): its Matches, its
 * Players, its duplicate names, its Tags and its audit log. The Admin here
 * holds the Admin role in a second Club and has it open. Every name is made up.
 */

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/db", () => ({
  prisma: {
    user: { findUnique: jest.fn() },
    player: { findFirst: jest.fn(), findMany: jest.fn(), count: jest.fn() },
    clubMember: { findMany: jest.fn() },
    match: { findMany: jest.fn(), count: jest.fn(), groupBy: jest.fn() },
    auditEvent: { findMany: jest.fn(), count: jest.fn() },
  },
}));

import { NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { clubRoleTable, openClubTable } from "@/lib/testing/club-role-table";
import { GET as listMatches } from "./matches/route";
import { GET as listPlayers } from "./players/route";
import { GET as listDuplicates } from "./players/duplicates/route";
import { GET as listTags } from "./tags/route";
import { GET as listAudit } from "./audit-events/route";

const HARBOUR = "club-harbour";
const at = (path: string) => new NextRequest(`http://localhost${path}`);
const whereOf = (fn: unknown, call = 0) => (jest.mocked(fn as jest.Mock).mock.calls[call]![0] as { where: unknown }).where;

let vectorTeamSince: Date | null = null;

beforeEach(() => {
  jest.clearAllMocks();
  vectorTeamSince = null;
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: "admin-h" } } as never);
  Object.assign(prisma, { clubRole: clubRoleTable([{ userId: "admin-h", role: "admin", clubId: HARBOUR }]), club: openClubTable() });
  // The Account has Harbour open, and is in the Clubs where it holds a role.
  jest.mocked(prisma.user.findUnique).mockImplementation((async () => ({
    openClubId: HARBOUR,
    vectorTeamSince,
    clubRoles: await prisma.clubRole.findMany({ where: { userId: "admin-h" } }),
  })) as never);
  jest.mocked(prisma.player.findFirst).mockResolvedValue(null);
  jest.mocked(prisma.clubMember.findMany).mockResolvedValue([]);
  jest.mocked(prisma.player.findMany).mockResolvedValue([]);
  jest.mocked(prisma.player.count).mockResolvedValue(0);
  jest.mocked(prisma.match.findMany).mockResolvedValue([]);
  jest.mocked(prisma.match.count).mockResolvedValue(0);
  jest.mocked(prisma.match.groupBy).mockResolvedValue([] as never);
  jest.mocked(prisma.auditEvent.findMany).mockResolvedValue([]);
  jest.mocked(prisma.auditEvent.count).mockResolvedValue(0);
});

it("lists the open Club's Matches, and counts its flagged ones", async () => {
  expect((await listMatches(at("/api/admin/matches?q=Rowan"))).status).toBe(200);
  expect(whereOf(prisma.match.findMany)).toMatchObject({ clubId: HARBOUR });
  expect(whereOf(prisma.match.count, 0)).toMatchObject({ clubId: HARBOUR });
  expect(whereOf(prisma.match.count, 1)).toEqual({ clubId: HARBOUR, flaggedAt: { not: null }, voidedAt: null });
});

it("lists the open Club's Players, the orphaned ones too", async () => {
  await listPlayers(at("/api/admin/players?q=Ro"));
  expect(whereOf(prisma.player.findMany)).toEqual({
    deletedAt: null,
    clubMemberships: { some: { clubId: HARBOUR } },
    displayName: { contains: "Ro", mode: "insensitive" },
  });
  await listPlayers(at("/api/admin/players?filter=orphaned"));
  expect(whereOf(prisma.player.findMany, 1)).toMatchObject({ clubMemberships: { some: { clubId: HARBOUR } } });
});

it("looks for duplicate names among the open Club's Unclaimed Players", async () => {
  await listDuplicates();
  expect(whereOf(prisma.player.findMany)).toEqual({
    userId: null,
    claimed: false,
    deletedAt: null,
    clubMemberships: { some: { clubId: HARBOUR } },
  });
});

it("lists the Tags of the open Club's Matches", async () => {
  await listTags();
  expect(whereOf(prisma.match.groupBy)).toEqual({ clubId: HARBOUR, tag: { not: null }, voidedAt: null });
});

it("shows the open Club's audit log; the Vector Team also sees entries about no one Club", async () => {
  await listAudit(at("/api/admin/audit-events"));
  expect(whereOf(prisma.auditEvent.findMany)).toEqual({ clubId: HARBOUR });
  expect(whereOf(prisma.auditEvent.count)).toEqual({ clubId: HARBOUR });

  vectorTeamSince = new Date("2026-01-01");
  await listAudit(at("/api/admin/audit-events"));
  expect(whereOf(prisma.auditEvent.findMany, 1)).toEqual({ OR: [{ clubId: HARBOUR }, { clubId: null }] });
});

it("shows an Admin who chose a Club they're no longer in their own Club instead", async () => {
  Object.assign(prisma, { clubRole: clubRoleTable([{ userId: "admin-h", role: "admin" }]), club: openClubTable() });
  expect((await listMatches(at("/api/admin/matches"))).status).toBe(200);
  expect(whereOf(prisma.match.findMany)).toMatchObject({ clubId: "founders-club" });
});
