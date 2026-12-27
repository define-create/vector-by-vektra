/**
 * POST /api/events/share { tag }: a Player who played in an Event shares its
 * Podium (#106). The share is a snapshot, so the link shows the Podium as it
 * was. The expected ranks are worked out by hand from the Matches below.
 * Every name is made up.
 */

import { NextRequest } from "next/server";

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/db", () => ({
  prisma: {
    user: { findUnique: jest.fn() },
    club: { findUnique: jest.fn() },
    match: { findMany: jest.fn() },
    player: { findMany: jest.fn(), findFirst: jest.fn() },
    givenBadge: { findMany: jest.fn(async () => []) },
    podiumShare: { create: jest.fn(async () => ({})) },
  },
}));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { POST } from "./route";

const p = (name: string, team: number) => ({ playerId: name, team, player: { displayName: name } });
const match = (id: string, d: number, t1: [string, string], t2: [string, string], score: [number, number]) => ({
  id,
  matchDate: new Date(`2026-12-${d}T23:00:00Z`),
  participants: [p(t1[0], 1), p(t1[1], 1), p(t2[0], 2), p(t2[1], 2)],
  games: [{ team1Score: score[0], team2Score: score[1] }],
});

// Riley wins all three. Casey, Morgan and Drew win one each; head-to-head
// points put Drew (+3) 2nd, Morgan (+1) 3rd and Casey (−8) 4th. Sam wins none.
const MATCHES = [
  match("m3", 21, ["Riley", "Morgan"], ["Casey", "Sam"], [11, 6]),
  match("m2", 20, ["Riley", "Casey"], ["Morgan", "Drew"], [11, 7]),
  match("m1", 19, ["Riley", "Drew"], ["Sam", "Casey"], [11, 4]),
];

function share(body: unknown) {
  return POST(new NextRequest("http://localhost/api/events/share", { method: "POST", body: JSON.stringify(body) }));
}

function savedSnapshot() {
  const call = jest.mocked(prisma.podiumShare.create).mock.calls[0]![0] as { data: { snapshotJson: unknown } };
  return call.data.snapshotJson as Record<string, unknown>;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: "user-riley" } } as never);
  jest.mocked(prisma.user.findUnique).mockResolvedValue({
    openClubId: "club-harbour",
    vectorTeamSince: null,
    player: { deletedAt: null, clubMemberships: [{ clubId: "club-harbour" }] },
    clubRoles: [],
  } as never);
  jest.mocked(prisma.club.findUnique).mockResolvedValue({ name: "Harbour Picklers" } as never);
  jest.mocked(prisma.match.findMany).mockResolvedValue(MATCHES as never);
  jest.mocked(prisma.player.findMany).mockImplementation((async ({ where }: { where: { id: { in: string[] } } }) =>
    where.id.in.map((id) => ({ id, displayName: id, rating: 1000 }))) as never);
  jest.mocked(prisma.player.findFirst).mockResolvedValue({ id: "Riley", displayName: "Riley" } as never);
});

it("saves the Event's Podium as it is now, for a Player who played in it", async () => {
  const res = await share({ tag: "Sunday Social" });

  expect(res.status).toBe(200);
  const { url } = await res.json();
  expect(url).toMatch(/^\/p\/[0-9a-f]{64}$/);

  expect(savedSnapshot()).toMatchObject({
    event: "Sunday Social",
    club: "Harbour Picklers",
    date: "2026-12-21",
    players: 5,
    matches: 3,
    sharedBy: "Riley",
    podium: [
      { rank: 1, displayName: "Riley", wins: 3, losses: 0 },
      { rank: 2, displayName: "Drew", wins: 1, losses: 1 },
      { rank: 3, displayName: "Morgan", wins: 1, losses: 1 },
    ],
  });
});

it("dates the Event by its last Match's Club Day, in the Club's time zone", async () => {
  // 03:00 UTC on Dec 22 is still Dec 21 in New York, but Dec 22 in London.
  jest.mocked(prisma.match.findMany).mockResolvedValue([
    { ...MATCHES[0], matchDate: new Date("2026-12-22T03:00:00Z") },
    ...MATCHES.slice(1),
  ] as never);

  jest.mocked(prisma.club.findUnique).mockResolvedValue({ name: "Harbour Picklers", timeZone: "America/New_York" } as never);
  await share({ tag: "Sunday Social" });
  expect(savedSnapshot().date).toBe("2026-12-21");

  jest.clearAllMocks();
  jest.mocked(prisma.club.findUnique).mockResolvedValue({ name: "Thames Dinkers", timeZone: "Europe/London" } as never);
  await share({ tag: "Sunday Social" });
  expect(savedSnapshot().date).toBe("2026-12-22");
});

it("puts everyone on ranks 1 to 3 on the Podium, ties included", async () => {
  // Casey and Morgan each win once and never meet: level, so both 2nd.
  // Drew and Sam lose both and never meet: both 3rd.
  jest.mocked(prisma.match.findMany).mockResolvedValue([
    match("m2", 20, ["Riley", "Morgan"], ["Drew", "Sam"], [11, 5]),
    match("m1", 19, ["Riley", "Casey"], ["Drew", "Sam"], [11, 5]),
  ] as never);

  await share({ tag: "Sunday Social" });

  const podium = savedSnapshot().podium as { rank: number; displayName: string }[];
  expect(podium.map((p) => [p.rank, p.displayName]).sort()).toEqual([
    [1, "Riley"],
    [2, "Casey"],
    [2, "Morgan"],
    [3, "Drew"],
    [3, "Sam"],
  ]);
});

it("refuses a Club member who didn't play in the Event, and saves nothing", async () => {
  jest.mocked(prisma.player.findFirst).mockResolvedValue({ id: "Kit", displayName: "Kit" } as never);

  const res = await share({ tag: "Sunday Social" });

  expect(res.status).toBe(403);
  expect(prisma.podiumShare.create).not.toHaveBeenCalled();
});

it("refuses an Account with no Player", async () => {
  jest.mocked(prisma.player.findFirst).mockResolvedValue(null);

  const res = await share({ tag: "Sunday Social" });

  expect(res.status).toBe(403);
  expect(prisma.podiumShare.create).not.toHaveBeenCalled();
});

it("refuses an Event with no Matches", async () => {
  jest.mocked(prisma.match.findMany).mockResolvedValue([] as never);

  const res = await share({ tag: "Sunday Social" });

  expect(res.status).toBe(404);
  expect(prisma.podiumShare.create).not.toHaveBeenCalled();
});

it("refuses anyone signed out", async () => {
  jest.mocked(getServerSession).mockResolvedValue(null);

  const res = await share({ tag: "Sunday Social" });

  expect(res.status).toBe(401);
  expect(prisma.podiumShare.create).not.toHaveBeenCalled();
});

it("stores only a hash of the link's token", async () => {
  const { token } = await (await share({ tag: "Sunday Social" })).json();

  const call = jest.mocked(prisma.podiumShare.create).mock.calls[0]![0] as { data: { tokenHash: string } };
  expect(call.data.tokenHash).toMatch(/^[0-9a-f]{64}$/);
  expect(call.data.tokenHash).not.toBe(token);
});
