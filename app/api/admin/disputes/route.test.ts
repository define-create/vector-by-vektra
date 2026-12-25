/**
 * @jest-environment node
 *
 * GET /api/admin/disputes — the open Disputes to settle (#48).
 */

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/db", () => ({ prisma: { dispute: { findMany: jest.fn() } } }));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { clubRoleTable, openClubTable, withAccountReads } from "@/lib/testing/club-role-table";

// The Admin holds the Founders Club's Admin role (#77); everyone else holds none.
beforeEach(() => Object.assign(prisma, { clubRole: clubRoleTable([{ userId: "admin", role: "admin" }]), club: openClubTable(), user: withAccountReads(prisma.user) }));
import { GET } from "./route";

const person = (id: string, displayName: string, deletedAt: Date | null = null) => ({ id, displayName, deletedAt });

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: "admin", role: "admin" } } as never);
  jest.mocked(prisma.dispute.findMany).mockResolvedValue([
    {
      id: "d1",
      raisedAt: new Date("2026-12-18T20:00:00Z"),
      raisedBy: { displayName: "Avery" },
      team1Score: 9,
      team2Score: 11,
      note: "We lost",
      players: [
        { team: 2, newName: "Harper", player: null },
        { team: 1, newName: null, player: person("p2", "Blake") },
        { team: 2, newName: null, player: person("p4", "Drew", new Date()) },
        { team: 1, newName: null, player: person("p1", "Avery") },
      ],
      match: {
        clubId: "founders-club",
        club: { name: "Founders Club" },
        tag: "Tuesday Ladder",
        createdAt: new Date("2026-12-18T18:00:00Z"),
        enteredBy: { displayName: "Gray" },
        participants: [
          { team: 1, player: person("p1", "Avery") },
          { team: 1, player: person("p2", "Blake") },
          { team: 2, player: person("p3", "Casey") },
          { team: 2, player: person("p4", "Drew") },
        ],
        games: [{ team1Score: 11, team2Score: 9 }],
      },
    },
  ] as never);
});

it("is only for Admins", async () => {
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: "u", role: "user" } } as never);
  expect((await GET()).status).toBe(403);
  expect(prisma.dispute.findMany).not.toHaveBeenCalled();
});

it("lists open Disputes on Matches that count, the oldest first", async () => {
  const { disputes } = await (await GET()).json();
  expect(jest.mocked(prisma.dispute.findMany).mock.calls[0]![0]).toMatchObject({
    where: { status: "open", match: { voidedAt: null, clubId: "founders-club" } },
    orderBy: { raisedAt: "asc" },
  });
  expect(disputes).toHaveLength(1);
  expect(disputes[0]).toMatchObject({
    id: "d1",
    raisedBy: "Avery",
    proposed: "Drew & Harper (new) beat Avery & Blake 11–9",
    note: "We lost",
    match: { event: "Tuesday Ladder", recordedBy: "Gray", result: "Avery & Blake beat Casey & Drew 11–9" },
  });
});

it("gives the proposal in Team order, with no id for a new or deleted Player", async () => {
  const { disputes } = await (await GET()).json();
  expect(disputes[0].proposal).toEqual({
    players: [
      { id: "p1", name: "Avery", isNew: false },
      { id: "p2", name: "Blake", isNew: false },
      { id: null, name: "Drew", isNew: false },
      { id: null, name: "Harper", isNew: true },
    ],
    scores: [9, 11],
  });
});

it("lists only the open Club's Disputes, for the Vector Team too (#82)", async () => {
  Object.assign(prisma, { user: { findUnique: jest.fn(async () => ({ openClubId: "club-harbour", vectorTeamSince: new Date() })) } });
  await GET();
  expect(jest.mocked(prisma.dispute.findMany).mock.calls[0]![0]!.where).toEqual({
    status: "open",
    match: { voidedAt: null, clubId: "club-harbour" },
  });
});
