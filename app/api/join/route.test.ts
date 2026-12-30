/**
 * Joining a Club with its link (#59, #60). A signed-in visitor becomes a
 * Member once; a signed-out visitor types a name and becomes a Guest. The
 * database is mocked. Every name is made up.
 */

import crypto from "crypto";

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("next/cache", () => ({ revalidateTag: jest.fn() }));
jest.mock("@/lib/db", () => ({ prisma: {} }));

import { NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { clubRoleTable } from "@/lib/testing/club-role-table";
import { POST } from "./route";

const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

const LIVE_TOKEN = "live-token-123";
const CLUB = { id: "founders-club", name: "Founders Club", joinTokenHash: sha256(LIVE_TOKEN), closedAt: null as Date | null };

let members: { clubId: string; playerId: string; leftAt: Date | null }[];
/** Members of Clubs with their Players, for the name check (#61). */
let clubPlayers: {
  clubId: string;
  leftAt: Date | null;
  player: { id: string; displayName: string; userId: string | null; deletedAt: Date | null; user: { guestSince: Date | null } | null };
}[];
let users: Record<string, unknown>[];
/** Merge review requests made (#134). */
let requests: Record<string, unknown>[];
let audits: Record<string, unknown>[];
/** Each Account's open Club as joining sets it (#78). */
let openClubs: Record<string, string>;

function signIn(userId: string | null) {
  jest.mocked(getServerSession).mockResolvedValue(userId && ({ user: { id: userId, role: "user" } } as never));
}

const join = (body: unknown, cookie?: string) =>
  POST(
    new NextRequest("http://localhost/api/join", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => {
  jest.clearAllMocks();
  members = [];
  clubPlayers = [];
  users = [];
  requests = [];
  audits = [];
  openClubs = {};
  CLUB.closedAt = null;
  signIn(null);
  Object.assign(prisma, {
    // Nobody here holds a Club role (#77): signing a Guest back in reads them.
    clubRole: clubRoleTable([]),
    club: {
      findUnique: jest.fn(async ({ where }) => (where.joinTokenHash === CLUB.joinTokenHash ? CLUB : null)),
    },
    player: {
      findFirst: jest.fn(async ({ where }) => {
        if (where.userId === "u-riley") return { id: "p-riley", displayName: "Riley Quinn" };
        // A picked Player (#134): still Unclaimed, and a current Member of the Club.
        const picked = clubPlayers.find(
          (m) => m.player.id === where.id && m.clubId === where.clubMemberships?.some?.clubId && m.leftAt === null,
        )?.player;
        return picked && picked.userId === null && picked.deletedAt === null ? { displayName: picked.displayName } : null;
      }),
      create: jest.fn(async ({ data }) => ({ id: `p-new-${data.userId}` })),
    },
    clubMember: {
      findUnique: jest.fn(async ({ where }) => {
        const { clubId, playerId } = where.clubId_playerId;
        return members.find((m) => m.clubId === clubId && m.playerId === playerId) ?? null;
      }),
      findMany: jest.fn(async ({ where }) =>
        clubPlayers.filter(
          (m) =>
            m.clubId === where.clubId &&
            m.leftAt === null &&
            m.player.deletedAt === null &&
            (where.player?.userId !== null || m.player.userId === null),
        ),
      ),
      upsert: jest.fn(async ({ where, create, update }) => {
        const { clubId, playerId } = where.clubId_playerId;
        const found = members.find((m) => m.clubId === clubId && m.playerId === playerId);
        if (found) Object.assign(found, update);
        else members.push({ leftAt: null, ...create });
      }),
    },
    user: {
      findUnique: jest.fn(async ({ where }) => {
        // Signed-in Accounts with no Player yet: one named, one not (#83).
        if (where.id === "u-no-player") return { displayName: "Alex Moreno", emailVerifiedAt: new Date(), guestSince: null };
        if (where.id === "u-nameless") return { displayName: "", emailVerifiedAt: new Date(), guestSince: null };
        return users.find((u) => u.handle === where.handle) ?? null;
      }),
      findFirst: jest.fn(async ({ where }) =>
        where.deviceSecretHash === sha256("live-guest-secret") ? { id: "u-old-guest", guestSince: new Date() } : null,
      ),
      create: jest.fn(async ({ data }) => {
        const row = { id: `u-guest-${users.length + 1}`, ...data, player: { id: `p-guest-${users.length + 1}` } };
        users.push(row);
        return row;
      }),
      update: jest.fn(async ({ where, data }) => {
        openClubs[where.id] = data.openClubId;
      }),
    },
    mergeRequest: {
      findFirst: jest.fn(async ({ where }) =>
        requests.find(
          (r) => r.keepPlayerId === where.keepPlayerId && r.mergePlayerId === where.mergePlayerId && r.decidedAt === null,
        ) ?? null,
      ),
      create: jest.fn(async ({ data }) => requests.push({ decidedAt: null, ...data })),
    },
    auditEvent: { create: jest.fn(async ({ data }) => audits.push(data)) },
  });
});

describe("a signed-in visitor", () => {
  beforeEach(() => signIn("u-riley"));

  it("becomes a Member of the Club", async () => {
    const res = await join({ token: LIVE_TOKEN });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "joined", clubName: "Founders Club" });
    expect(members).toEqual([{ clubId: "founders-club", playerId: "p-riley", leftAt: null }]);
  });

  it("becomes a Member only once", async () => {
    await join({ token: LIVE_TOKEN });
    const again = await join({ token: LIVE_TOKEN });
    expect(await again.json()).toEqual({ status: "already_member", clubName: "Founders Club" });
    expect(members).toHaveLength(1);
  });

  it("comes back after leaving", async () => {
    members.push({ clubId: "founders-club", playerId: "p-riley", leftAt: new Date("2026-12-01") });
    expect(await (await join({ token: LIVE_TOKEN })).json()).toMatchObject({ status: "joined" });
    expect(members[0].leftAt).toBeNull();
  });

  it("gets a Player under the Account's name, a Member of the Club, when it has none yet (#83)", async () => {
    signIn("u-no-player");
    expect(await (await join({ token: LIVE_TOKEN })).json()).toMatchObject({ status: "joined" });
    expect(prisma.player.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: "u-no-player",
          displayName: "Alex Moreno",
          claimed: true,
          clubMemberships: { create: { clubId: "founders-club" } },
        }),
      }),
    );
    expect(openClubs).toEqual({ "u-no-player": "founders-club" });
  });

  it("is sent to give its name first when the Account has neither a Player nor a name", async () => {
    signIn("u-nameless");
    expect(await (await join({ token: LIVE_TOKEN })).json()).toMatchObject({ status: "no_player" });
    expect(prisma.player.create).not.toHaveBeenCalled();
    expect(members).toEqual([]);
  });

  it("opens the Club joined (#78)", async () => {
    await join({ token: LIVE_TOKEN });
    expect(openClubs).toEqual({ "u-riley": "founders-club" });
  });

  it("opens the Club when they were already a Member, since they asked to go there (#78)", async () => {
    members.push({ clubId: "founders-club", playerId: "p-riley", leftAt: null });
    await join({ token: LIVE_TOKEN });
    expect(openClubs).toEqual({ "u-riley": "founders-club" });
  });

  it("makes no Guest, even with a name", async () => {
    await join({ token: LIVE_TOKEN, name: "Riley" });
    expect(prisma.user.create).not.toHaveBeenCalled();
  });
});

describe("a signed-in Player joining a Club with Unclaimed Players (#134)", () => {
  /** An Unclaimed Member of the Club, with their live Matches. */
  const unclaimed = (id: string, displayName: string, matchCount: number, lastPlayed: string | null) => ({
    clubId: "founders-club",
    leftAt: null,
    player: {
      id,
      displayName,
      userId: null,
      deletedAt: null,
      user: null,
      _count: { matchParticipants: matchCount },
      matchParticipants: lastPlayed ? [{ match: { matchDate: new Date(lastPlayed) } }] : [],
    },
  });

  beforeEach(() => {
    signIn("u-riley");
    clubPlayers = [
      unclaimed("p-rileigh", "Rileigh", 2, "2026-09-14T18:00:00Z"),
      unclaimed("p-rq", "Riley Q", 14, "2026-12-19T18:00:00Z"),
      unclaimed("p-quinn", "R. Quinn", 6, "2026-11-30T18:00:00Z"),
      unclaimed("p-rileyb", "riley b", 3, "2026-10-02T18:00:00Z"),
    ];
  });

  it("asks first, and lists the Club's Unclaimed Players, the likely ones first, without joining", async () => {
    const res = await join({ token: LIVE_TOKEN });
    expect(await res.json()).toEqual({
      status: "played_here",
      clubName: "Founders Club",
      players: [
        // Their Nickname starts with "Riley", ignoring case: the newest played first.
        { id: "p-rq", name: "Riley Q", matchCount: 14, lastPlayed: "2026-12-19T18:00:00.000Z", likely: true },
        { id: "p-rileyb", name: "riley b", matchCount: 3, lastPlayed: "2026-10-02T18:00:00.000Z", likely: true },
        { id: "p-quinn", name: "R. Quinn", matchCount: 6, lastPlayed: "2026-11-30T18:00:00.000Z", likely: false },
        { id: "p-rileigh", name: "Rileigh", matchCount: 2, lastPlayed: "2026-09-14T18:00:00.000Z", likely: false },
      ],
    });
    expect(members).toEqual([]);
    expect(requests).toEqual([]);
  });

  it("asking makes them a Member and sends one review request to this Club's Admins, with the new reason and no names", async () => {
    const res = await join({ token: LIVE_TOKEN, mergePlayerId: "p-quinn" });
    expect(await res.json()).toEqual({
      status: "joined",
      clubName: "Founders Club",
      asked: { playerId: "p-quinn", name: "R. Quinn" },
    });
    expect(members).toEqual([{ clubId: "founders-club", playerId: "p-riley", leftAt: null }]);
    expect(requests).toEqual([
      {
        decidedAt: null,
        clubId: "founders-club",
        keepUserId: "u-riley",
        keepPlayerId: "p-riley",
        mergeUserId: null,
        mergePlayerId: "p-quinn",
        inviteClaimed: false,
        reason: "This Account asked to add this Player's Matches when it joined with the Club's link.",
      },
    ]);
  });

  it("never sends a second open request for the same Account and Player", async () => {
    await join({ token: LIVE_TOKEN, mergePlayerId: "p-quinn" });
    members.length = 0;
    await join({ token: LIVE_TOKEN, mergePlayerId: "p-quinn" });
    expect(requests).toHaveLength(1);
  });

  it("still joins, with no request, when the picked Player was claimed in the meantime", async () => {
    clubPlayers.find((m) => m.player.id === "p-quinn")!.player.userId = "u-someone";
    const res = await join({ token: LIVE_TOKEN, mergePlayerId: "p-quinn" });
    expect(await res.json()).toEqual({ status: "joined", clubName: "Founders Club" });
    expect(members).toHaveLength(1);
    expect(requests).toEqual([]);
  });

  it('"No, I\'m new here" only makes them a Member', async () => {
    const res = await join({ token: LIVE_TOKEN, newHere: true });
    expect(await res.json()).toEqual({ status: "joined", clubName: "Founders Club" });
    expect(members).toEqual([{ clubId: "founders-club", playerId: "p-riley", leftAt: null }]);
    expect(requests).toEqual([]);
  });

  it("doesn't ask a Player who is already a Member", async () => {
    members.push({ clubId: "founders-club", playerId: "p-riley", leftAt: null });
    expect(await (await join({ token: LIVE_TOKEN })).json()).toEqual({ status: "already_member", clubName: "Founders Club" });
  });

  it("asks a Player who left and comes back", async () => {
    members.push({ clubId: "founders-club", playerId: "p-riley", leftAt: new Date("2026-12-01") });
    expect(await (await join({ token: LIVE_TOKEN })).json()).toMatchObject({ status: "played_here" });
  });

  it("doesn't ask in a Club with no Unclaimed Players", async () => {
    clubPlayers = [];
    expect(await (await join({ token: LIVE_TOKEN })).json()).toEqual({ status: "joined", clubName: "Founders Club" });
  });

  it("doesn't ask an Account with no Player yet: it joins as before (#83)", async () => {
    signIn("u-no-player");
    expect(await (await join({ token: LIVE_TOKEN })).json()).toEqual({ status: "joined", clubName: "Founders Club" });
  });
});

describe("a signed-out visitor (#60)", () => {
  it("joins with a name as a Guest: an Account, its Player, and a membership in this Club", async () => {
    const res = await join({ token: LIVE_TOKEN, name: "  Sam   Rivera " });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "guest", clubName: "Founders Club" });

    const { data } = (prisma.user.create as jest.Mock).mock.calls[0][0];
    expect(data).toMatchObject({
      displayName: "Sam Rivera",
      handle: "samrivera",
      guestSince: expect.any(Date),
      player: {
        create: {
          displayName: "Sam Rivera",
          claimed: true,
          clubMemberships: { create: { clubId: "founders-club" } },
        },
      },
    });
    expect(data.email).toMatch(/^guest-[0-9a-f]+@guest\.invalid$/);
    expect(data.passwordHash).not.toMatch(/^\$2/);
  });

  it("opens the Club the Guest joined (#78)", async () => {
    await join({ token: LIVE_TOKEN, name: "Sam Rivera" });
    expect((prisma.user.create as jest.Mock).mock.calls[0][0].data.openClubId).toBe("founders-club");
  });

  it("keeps the device secret only in an http-only cookie, and only its hash in the database", async () => {
    const res = await join({ token: LIVE_TOKEN, name: "Sam" });

    const cookie = res.headers.get("set-cookie")!;
    expect(cookie).toMatch(/^vector_guest=[A-Za-z0-9_-]{40,};/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Max-Age=34560000/);
    const secret = cookie.split(";")[0].split("=")[1];

    const { data } = (prisma.user.create as jest.Mock).mock.calls[0][0];
    expect(data.deviceSecretHash).toBe(sha256(secret));
    expect(JSON.stringify(data)).not.toContain(secret);
    const answer = await res.text();
    expect(answer).not.toContain(secret);
    expect(answer).not.toContain("guest.invalid");
  });

  it("records who joined, without the placeholder email", async () => {
    await join({ token: LIVE_TOKEN, name: "Sam" });
    expect(audits).toEqual([
      expect.objectContaining({ entityType: "Player", entityId: "p-guest-1", actionType: "claim_profile" }),
    ]);
    expect(JSON.stringify(audits)).not.toContain("guest.invalid");
  });

  it("won't make a second Guest over this device's Guest that still works", async () => {
    const res = await join({ token: LIVE_TOKEN, name: "Sam" }, "vector_guest=live-guest-secret");
    expect(res.status).toBe(409);
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it("replaces a Guest cookie that no longer works", async () => {
    const res = await join({ token: LIVE_TOKEN, name: "Sam" }, "vector_guest=a-dead-secret");
    expect(res.status).toBe(200);
    expect(prisma.user.create).toHaveBeenCalled();
  });

  it.each([{}, { name: "" }, { name: "   " }, { name: "x".repeat(51) }])("asks for a name first: %p", async (extra) => {
    const res = await join({ token: LIVE_TOKEN, ...extra });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("Enter a nickname, up to 50 characters.");
    expect(prisma.user.create).not.toHaveBeenCalled();
  });
});

describe("the name check (#61)", () => {
  const member = (
    displayName: string,
    who: "account" | "unclaimed" | "guest",
    extra: { clubId?: string; leftAt?: Date | null; deletedAt?: Date | null } = {},
  ) =>
    clubPlayers.push({
      clubId: extra.clubId ?? "founders-club",
      leftAt: extra.leftAt ?? null,
      player: {
        id: `p-${clubPlayers.length + 1}`,
        displayName,
        deletedAt: extra.deletedAt ?? null,
        userId: who === "unclaimed" ? null : `u-${clubPlayers.length + 1}`,
        user: who === "unclaimed" ? null : { guestSince: who === "guest" ? new Date("2026-12-20") : null },
      },
    });

  it("asks whether a Member with an Account is them, and makes nothing", async () => {
    member("Ed Park", "account");
    const res = await join({ token: LIVE_TOKEN, name: "Ed Park" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      status: "name_match",
      clubName: "Founders Club",
      name: "Ed Park",
      found: { account: true, unclaimed: false, guest: false },
    });
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("points to an Invite when the Member is Unclaimed", async () => {
    member("Ed Park", "unclaimed");
    expect(await (await join({ token: LIVE_TOKEN, name: "Ed Park" })).json()).toMatchObject({
      status: "name_match",
      found: { account: false, unclaimed: true, guest: false },
    });
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it("tells a Guest Member apart, since a Guest can't sign in with an email", async () => {
    member("Ed Park", "guest");
    expect(await (await join({ token: LIVE_TOKEN, name: "Ed Park" })).json()).toMatchObject({
      found: { account: false, unclaimed: false, guest: true },
    });
  });

  it("reports every kind of match when several Members share the name", async () => {
    member("Ed Park", "account");
    member("ed park", "unclaimed");
    expect(await (await join({ token: LIVE_TOKEN, name: "Ed Park" })).json()).toMatchObject({
      found: { account: true, unclaimed: true, guest: false },
    });
  });

  it("matches by the name key, ignoring case and spacing on both sides", async () => {
    member("ED  park ", "account");
    expect(await (await join({ token: LIVE_TOKEN, name: "  ed   Park" })).json()).toMatchObject({
      status: "name_match",
      found: { account: true },
    });
  });

  it.each([
    ["no one has the name", "Riley Chen", {}],
    ["the match is in another Club", "Ed Park", { clubId: "another-club" }],
    ["the match left the Club", "Ed Park", { leftAt: new Date("2026-12-01") }],
    ["the match was merged or removed", "Ed Park", { deletedAt: new Date("2026-12-01") }],
  ])("makes the Guest when %s", async (_why, name, extra) => {
    member("Ed Park", "account", extra);
    const res = await join({ token: LIVE_TOKEN, name });
    expect(await res.json()).toMatchObject({ status: "guest" });
    expect(prisma.user.create).toHaveBeenCalledTimes(1);
  });

  it('makes a new Player for "I\'m a different Ed Park", linked to no one', async () => {
    member("Ed Park", "account");
    member("Ed Park", "unclaimed");
    const res = await join({ token: LIVE_TOKEN, name: "Ed Park", differentPerson: true });
    expect(await res.json()).toEqual({ status: "guest", clubName: "Founders Club" });

    const { data } = (prisma.user.create as jest.Mock).mock.calls[0][0];
    expect(data.player).toEqual({ create: expect.objectContaining({ displayName: "Ed Park" }) });
    // A new Player, never one of theirs.
    expect(JSON.stringify(data)).not.toMatch(/p-1|p-2|u-1/);
  });
});

describe("a link that doesn't work", () => {
  it.each([
    ["replaced or unknown", "an-old-token"],
    ["missing", ""],
  ])("is refused when %s, and nothing is made", async (_why, token) => {
    signIn(null);
    const res = await join({ token, name: "Sam" });
    expect(res.status).toBe(410);
    expect(await res.json()).toEqual({ error: "This link no longer works. Ask a member for the current one." });
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.clubMember.upsert).not.toHaveBeenCalled();
  });

  it("is refused for a closed Club", async () => {
    CLUB.closedAt = new Date("2026-12-01");
    signIn("u-riley");
    expect((await join({ token: LIVE_TOKEN })).status).toBe(410);
  });
});
