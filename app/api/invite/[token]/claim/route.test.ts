/**
 * Opening an Invite while signed in (#68). An Account without a Player claims
 * the Invite's Player, as before. An Account that has a Player gets the
 * Invite's Player merged into it through the Merge service, or, when the two
 * played in the same Match, a merge review request for an Admin. Nobody
 * claims with an Invite they made. The database is a small in-memory
 * stand-in. Every name is made up.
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

const open = () =>
  POST(new NextRequest(`http://localhost/api/invite/${TOKEN}/claim`, { method: "POST" }), {
    params: Promise.resolve({ token: TOKEN }),
  });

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
  });

  it("asks an Admin instead when the two Players played in the same Match, and merges nothing", async () => {
    match("m2", "p-jo", "p-jo-shadow");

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

  it("merges only once when the Invite is opened twice at the same moment", async () => {
    const answers = await Promise.all([open(), open()]);

    expect(answers.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(db.auditEvent).toHaveLength(1);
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

  it("refuses an Invite that's used or expired, and someone signed out", async () => {
    invite().claimedAt = new Date();
    expect((await open()).status).toBe(409);

    invite().claimedAt = null;
    invite().expiresAt = new Date(Date.now() - 1000);
    expect((await open()).status).toBe(400);

    signInAs(null);
    expect((await open()).status).toBe(401);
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
