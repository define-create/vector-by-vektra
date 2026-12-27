/**
 * Opening an Invite. Signed out (#67), a Guest is made that owns the Invite's
 * Player. An Account without a Player claims it. An Account that has a Player
 * gets the Invite's Player merged into it through the Merge service, or, when
 * the two played in the same Match, a merge review request for an Admin (#68).
 * A claimed Player becomes a Member of the Invite's Club (#66). Nobody claims
 * with an Invite they made. The database is a small in-memory stand-in. Every
 * name is made up.
 */

import crypto from "crypto";
import { NextRequest } from "next/server";

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("next/cache", () => ({ revalidateTag: jest.fn() }));
jest.mock("@/lib/email", () => ({ sendInviteClaimedEmail: jest.fn().mockResolvedValue(undefined) }));
jest.mock("@/lib/db", () => ({ prisma: {} }));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { sendInviteClaimedEmail } from "@/lib/email";
import { fakePrisma, type Row } from "@/lib/testing/fake-prisma";
import { POST } from "./route";

const { db, reset } = fakePrisma();
const TOKEN = "invite-token-1";

function signInAs(id: string | null) {
  jest.mocked(getServerSession).mockResolvedValue(id ? ({ user: { id } } as never) : null);
}

const open = (token = TOKEN, cookie?: string) =>
  POST(
    new NextRequest(`http://localhost/api/invite/${token}/claim`, {
      method: "POST",
      headers: cookie ? { cookie } : {},
    }),
    { params: Promise.resolve({ token }) },
  );

const memberships = (playerId: string) =>
  db.clubMember.filter((m) => m.playerId === playerId && m.clubId === "founders-club" && !m.leftAt);

const user = (id: string, displayName: string): Row => ({ id, email: `${id}@example.com`, displayName, guestSince: null, retiredAt: null });
const player = (id: string, userId: string | null, displayName: string): Row => ({
  id, userId, displayName, claimed: userId !== null, claimedAt: null, deletedAt: null,
});

/** A Match with these Players, one per Team plus a made-up partner each. */
function match(id: string, team1: string, team2: string) {
  db.match.push({ id, enteredByUserId: "u-kit", voidedAt: null });
  for (const [team, pid] of [[1, team1], [1, `${id}-p1`], [2, team2], [2, `${id}-p2`]] as const) {
    db.matchParticipant.push({ id: `${id}-${pid}`, matchId: id, playerId: pid, team });
  }
}

const findPlayer = (id: string) => db.player.find((p) => p.id === id)!;
const invite = () => db.inviteToken[0]!;

beforeEach(() => {
  jest.clearAllMocks();
  Object.assign(prisma, reset());
  db.club.push({ id: "founders-club", name: "Founders Club", deletedAt: null, mergedIntoId: null });
  db.user.push(user("u-kit", "Kit"), user("u-jo", "Jo Lane"));
  db.player.push(player("p-kit", "u-kit", "Kit"), player("p-jo-shadow", null, "Jo"));
  db.inviteToken.push({
    id: "inv-1",
    tokenHash: crypto.createHash("sha256").update(TOKEN).digest("hex"),
    playerId: "p-jo-shadow",
    invitedByUserId: "u-kit",
    expiresAt: new Date(Date.now() + 86_400_000),
    claimedAt: null,
    claimedByUserId: null,
  });
  match("m1", "p-kit", "p-jo-shadow");
  signInAs("u-jo");
});

describe("an Account without a Player", () => {
  it("claims the Invite's Player, as before", async () => {
    const res = await open();

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, outcome: "claimed" });
    expect(findPlayer("p-jo-shadow")).toMatchObject({ userId: "u-jo", claimed: true });
    expect(invite()).toMatchObject({ claimedAt: expect.any(Date), claimedByUserId: "u-jo" });
    expect(sendInviteClaimedEmail).toHaveBeenCalledWith("u-kit@example.com", "Kit", "Jo");
  });

  it("makes the Player a Member of the Invite's Club (#66)", async () => {
    await open();

    expect(memberships("p-jo-shadow")).toHaveLength(1);
  });
});

describe("an Account with a Player", () => {
  beforeEach(() => db.player.push(player("p-jo", "u-jo", "Jo Lane")));

  it("gets the Invite's Player merged into its own, and the Invite is used", async () => {
    const res = await open();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, outcome: "merged", message: "Jo's Matches are now part of your history." });
    expect(db.matchParticipant.find((p) => p.id === "m1-p-jo-shadow")!.playerId).toBe("p-jo");
    expect(findPlayer("p-jo-shadow").deletedAt).toEqual(expect.any(Date));
    expect(invite()).toMatchObject({ claimedAt: expect.any(Date), claimedByUserId: "u-jo" });
    expect(db.auditEvent).toEqual([
      expect.objectContaining({ actionType: "merge_player", entityId: "p-jo", metadata: expect.objectContaining({ mergeId: "p-jo-shadow", inviteTokenId: "inv-1" }) }),
    ]);
    expect(sendInviteClaimedEmail).toHaveBeenCalledWith("u-kit@example.com", "Kit", "Jo");
    expect(db.mergeRequest).toHaveLength(0);
    expect(memberships("p-jo")).toHaveLength(1);
  });

  it("asks an Admin instead when the two Players played in the same Match, and merges nothing", async () => {
    match("m2", "p-jo", "p-jo-shadow");
    for (const playerId of ["p-jo", "p-jo-shadow"]) db.clubMember.push({ id: `cm-${playerId}`, clubId: "founders-club", playerId });

    const res = await open();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ok: true,
      outcome: "review",
      message: "You and Jo played in the same Match, so an Admin will check before anything is merged.",
    });
    expect(findPlayer("p-jo-shadow")).toMatchObject({ deletedAt: null, userId: null });
    expect(db.matchParticipant.filter((p) => p.playerId === "p-jo-shadow")).toHaveLength(2);
    expect(db.mergeRequest).toEqual([
      expect.objectContaining({
        clubId: "founders-club",
        keepUserId: "u-jo",
        keepPlayerId: "p-jo",
        mergeUserId: null,
        mergePlayerId: "p-jo-shadow",
        inviteClaimed: false,
        decidedAt: null,
      }),
    ]);
    expect(db.mergeRequest[0].reason).not.toMatch(/Jo/);
    // Nothing was claimed, so the Invite still works if an Admin declines.
    expect(invite()).toMatchObject({ claimedAt: null, claimedByUserId: null });
    expect(sendInviteClaimedEmail).not.toHaveBeenCalled();
  });

  it("asks the Admins of the Club both Players are Members of (#82)", async () => {
    match("m2", "p-jo", "p-jo-shadow");
    for (const playerId of ["p-jo", "p-jo-shadow"]) db.clubMember.push({ id: `cm-${playerId}`, clubId: "club-harbour", playerId });

    await open();

    expect(db.mergeRequest).toEqual([expect.objectContaining({ keepPlayerId: "p-jo", clubId: "club-harbour" })]);
  });

  it("merges only once when the Invite is opened twice at the same moment", async () => {
    const answers = await Promise.all([open(), open()]);

    expect(answers.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(db.auditEvent).toHaveLength(1);
  });
});

describe("an Invite made in another Club", () => {
  /** The Invite was made in Harbour Lane, where Jo's Unclaimed Player plays. */
  beforeEach(() => {
    db.club.push({ id: "club-harbour", name: "Harbour Lane", deletedAt: null, mergedIntoId: null });
    db.clubMember.push({ id: "cm-harbour-jo", clubId: "club-harbour", playerId: "p-jo-shadow", leftAt: null });
    invite().clubId = "club-harbour";
  });
  const clubsOf = (playerId: string) => db.clubMember.filter((m) => m.playerId === playerId && !m.leftAt).map((m) => m.clubId);
  const account = (id: string) => db.user.find((u) => u.id === id)!;

  it("makes the claimed Player a Member of that Club, not the Founders Club, and opens it", async () => {
    await open();

    expect(clubsOf("p-jo-shadow")).toEqual(["club-harbour"]);
    expect(account("u-jo").openClubId).toBe("club-harbour");
  });

  it("makes an Account's own Player a Member of that Club after the merge, and opens it", async () => {
    db.player.push(player("p-jo", "u-jo", "Jo Lane"));

    await open();

    expect(clubsOf("p-jo")).toEqual(["club-harbour"]);
    expect(account("u-jo").openClubId).toBe("club-harbour");
  });

  it("makes the Guest a Member of that Club", async () => {
    signInAs(null);

    await open();

    const guest = db.user.find((u) => u.guestSince)!;
    expect(clubsOf("p-jo-shadow")).toEqual(["club-harbour"]);
    expect(guest.openClubId).toBe("club-harbour");
  });

  it("refuses when that Club was deleted, and the Invite stays unused", async () => {
    db.club.find((c) => c.id === "club-harbour")!.deletedAt = new Date("2026-12-20");

    const res = await open();

    expect(res.status).toBe(404);
    expect(findPlayer("p-jo-shadow").userId).toBeNull();
    expect(invite().claimedAt).toBeNull();
  });

  it("refuses when its Player was removed from that Club since, as a Guest, a claim or a merge, and keeps them out", async () => {
    db.clubMember.find((m) => m.id === "cm-harbour-jo")!.leftAt = new Date("2026-12-20");
    db.player.push(player("p-ash", "u-ash", "Ash"));
    db.user.push(user("u-ash", "Ash"));

    for (const who of [null, "u-jo", "u-ash"]) {
      signInAs(who);
      const res = await open();
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: "This Invite link doesn't work. Ask whoever sent it for a new one." });
    }

    expect(clubsOf("p-jo-shadow")).toEqual([]);
    expect(clubsOf("p-ash")).toEqual([]);
    expect(findPlayer("p-jo-shadow").userId).toBeNull();
    expect(db.user.some((u) => u.guestSince)).toBe(false);
    expect(invite().claimedAt).toBeNull();
  });
});

describe("refusals", () => {
  it("refuses an Invite made by the same Account, and changes nothing", async () => {
    signInAs("u-kit");

    const res = await open();

    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({
      error: "You made this Invite, so you can't claim with it. Send it to the person it's for.",
    });
    expect(findPlayer("p-jo-shadow")).toMatchObject({ userId: null, deletedAt: null });
    expect(invite().claimedAt).toBeNull();
  });

  it("refuses an Invite that's used, expired or unknown", async () => {
    invite().claimedAt = new Date();
    expect((await open()).status).toBe(409);

    invite().claimedAt = null;
    invite().expiresAt = new Date(Date.now() - 1000);
    expect((await open()).status).toBe(400);

    expect((await open("no-such-token")).status).toBe(404);
  });

  it("hands the Invite back when the merge is refused for another reason", async () => {
    db.player.push(player("p-jo", "u-jo", "Jo Lane"));
    findPlayer("p-jo-shadow").deletedAt = null;
    // The Account's Player was merged away a moment ago.
    jest.spyOn(prisma.player, "findUnique").mockImplementation((async ({ where }: { where: { id: string } }) =>
      where.id === "p-jo" ? { ...findPlayer("p-jo"), deletedAt: new Date() } : findPlayer(where.id)) as never);

    const res = await open();

    expect(res.status).toBe(409);
    expect(invite().claimedAt).toBeNull();
  });
});

describe("signed out (#67)", () => {
  beforeEach(() => signInAs(null));

  const guests = () => db.user.filter((u) => u.guestSince);

  it("makes a Guest who owns the Player and is a Member of the Club, and the Invite is used", async () => {
    const res = await open();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, outcome: "guest" });
    expect(guests()).toHaveLength(1);
    const guest = guests()[0];
    expect(guest).toMatchObject({ displayName: "Jo", guestSince: expect.any(Date), deviceSecretHash: expect.any(String) });
    expect(guest.email).toMatch(/\.invalid$/);
    expect(findPlayer("p-jo-shadow")).toMatchObject({ userId: guest.id, claimed: true });
    expect(memberships("p-jo-shadow")).toHaveLength(1);
    expect(invite()).toMatchObject({ claimedAt: expect.any(Date), claimedByUserId: guest.id });
    expect(db.auditEvent).toEqual([
      expect.objectContaining({ actionType: "claim_via_invite", entityId: "p-jo-shadow", metadata: expect.objectContaining({ claimedByUserId: guest.id, inviteTokenId: "inv-1" }) }),
    ]);
  });

  it("gives the phone the Guest's secret, so it can sign in", async () => {
    const res = await open();

    const cookie = res.cookies.get("vector_guest");
    expect(cookie?.value).toEqual(expect.any(String));
    expect(cookie?.httpOnly).toBe(true);
    expect(guests()[0].deviceSecretHash).not.toBe(cookie?.value); // only its hash is kept
  });

  it("still emails whoever made the Invite", async () => {
    await open();

    expect(sendInviteClaimedEmail).toHaveBeenCalledWith("u-kit@example.com", "Kit", "Jo");
  });

  it.each([
    ["used", () => { invite().claimedAt = new Date(); }, 409, "This Invite has already been used. Ask Kit for a new one."],
    ["expired", () => { invite().expiresAt = new Date(Date.now() - 1000); }, 400, "This Invite has expired. Ask Kit for a new one."],
  ])("refuses an Invite that's %s, and makes nothing", async (_name, arrange, status, error) => {
    arrange();

    const res = await open();

    expect(res.status).toBe(status);
    expect(await res.json()).toEqual({ error });
    expect(guests()).toHaveLength(0);
    expect(res.cookies.get("vector_guest")).toBeUndefined();
  });

  it("refuses an unknown Invite, and makes nothing", async () => {
    const res = await open("no-such-token");

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "This Invite link doesn't work. Ask whoever sent it for a new one." });
    expect(guests()).toHaveLength(0);
  });

  it("claims the Player exactly once when the Invite is opened twice at the same moment", async () => {
    const answers = await Promise.all([open(), open()]);

    expect(answers.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(guests()).toHaveLength(1);
    expect(findPlayer("p-jo-shadow").userId).toBe(guests()[0].id);
    expect(db.auditEvent).toHaveLength(1);
  });

  it("makes no second Guest on a phone whose Guest still works", async () => {
    db.user.push({ ...user("u-guest", "Sam"), guestSince: new Date("2026-12-20"), deviceSecretHash: crypto.createHash("sha256").update("phone-secret").digest("hex") });

    const res = await open(TOKEN, "vector_guest=phone-secret");

    expect(res.status).toBe(409);
    expect(guests()).toHaveLength(1);
    expect(invite().claimedAt).toBeNull();
  });
});
