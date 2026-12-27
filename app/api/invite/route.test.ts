/**
 * Creating an Invite (#66). Whoever vouches must know the Player: someone who
 * played a Match with them, the Account that recorded a Match they're in, or
 * an Admin or Scorekeeper. A Guest never can (#60), and the Player must still
 * be Unclaimed. All of it within the inviter's open Club: the Invite is made
 * there, for one of its Members, and claiming it joins that Club. The
 * database is a small in-memory stand-in. Every name is made up.
 */

import { NextRequest } from "next/server";

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/email", () => ({ sendInviteEmail: jest.fn().mockResolvedValue(undefined) }));
jest.mock("@/lib/db", () => ({ prisma: {} }));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { sendInviteEmail } from "@/lib/email";
import { fakePrisma, type Row } from "@/lib/testing/fake-prisma";
import { POST } from "./route";

const { db, reset } = fakePrisma();

const invite = (body: Record<string, unknown> = { playerId: "p-drew" }) =>
  POST(
    new NextRequest("http://localhost/api/invite", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );

function signInAs(id: string) {
  jest.mocked(getServerSession).mockResolvedValue({ user: { id } } as never);
}

const user = (id: string, displayName: string, extra: Partial<Row> = {}): Row => ({
  id, email: `${id}@example.com`, displayName, role: "user", scorekeeperSince: null, guestSince: null, retiredAt: null, ...extra,
});
/** A Player, a Member of the Founders Club unless other Clubs are given. */
function player(id: string, userId: string | null, displayName: string, clubs = ["founders-club"]): Row {
  for (const clubId of clubs) db.clubMember.push({ id: `${clubId}-${id}`, clubId, playerId: id, leftAt: null });
  return { id, userId, displayName, claimed: userId !== null, deletedAt: null };
}

/** A role in a Club (#77): the Founders Club unless another is given. */
function role(userId: string, kind: "admin" | "scorekeeper", clubId = "founders-club") {
  db.clubRole.push({ id: `${clubId}-${userId}-${kind}`, clubId, userId, role: kind });
}

/** A Match recorded by `by`, with these four Players, in the Founders Club unless another is given. */
function match(id: string, by: string, players: string[], voidedAt: Date | null = null, clubId = "founders-club") {
  db.match.push({ id, enteredByUserId: by, voidedAt, clubId });
  players.forEach((playerId, i) => db.matchParticipant.push({ id: `${id}-${playerId}`, matchId: id, playerId, team: i < 2 ? 1 : 2 }));
}

beforeEach(() => {
  jest.clearAllMocks();
  Object.assign(prisma, reset());
  db.player.push(player("p-drew", null, "Drew"), player("p-a", null, "Ash"), player("p-b", null, "Bo"), player("p-c", null, "Cy"));
});

describe("who can create an Invite", () => {
  it("someone who played a Match with the Player", async () => {
    db.user.push(user("u-riley", "Riley"));
    db.player.push(player("p-riley", "u-riley", "Riley"));
    match("m1", "u-other", ["p-riley", "p-a", "p-drew", "p-b"]);
    signInAs("u-riley");

    const res = await invite();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ token: expect.any(String), url: expect.stringMatching(/^\/invite\//) });
    expect(db.inviteToken).toEqual([expect.objectContaining({ playerId: "p-drew", invitedByUserId: "u-riley" })]);
  });

  it("the Account that recorded a Match the Player is in, without playing in it", async () => {
    db.user.push(user("u-rec", "Rec"));
    db.player.push(player("p-rec", "u-rec", "Rec"));
    match("m1", "u-rec", ["p-a", "p-b", "p-drew", "p-c"]);
    signInAs("u-rec");

    const res = await invite();

    expect(res.status).toBe(200);
    expect(db.inviteToken).toEqual([expect.objectContaining({ playerId: "p-drew", invitedByUserId: "u-rec" })]);
  });

  it("an Admin of the Club, with no Match in common", async () => {
    db.user.push(user("u-admin", "Ada"));
    role("u-admin", "admin");
    signInAs("u-admin");

    expect((await invite()).status).toBe(200);
    expect(db.inviteToken).toHaveLength(1);
  });

  it("a Scorekeeper of the Club, with no Match in common", async () => {
    db.user.push(user("u-keeper", "Kee"));
    role("u-keeper", "scorekeeper");
    signInAs("u-keeper");

    expect((await invite()).status).toBe(200);
    expect(db.inviteToken).toHaveLength(1);
  });
});

describe("in the inviter's open Club", () => {
  it("is made in the Club the inviter has open", async () => {
    db.user.push(user("u-ada", "Ada", { openClubId: "club-harbour" }));
    db.player.push(player("p-ada", "u-ada", "Ada", ["founders-club", "club-harbour"]), player("p-gil", null, "Gil", ["club-harbour"]));
    role("u-ada", "admin", "club-harbour");
    signInAs("u-ada");

    expect((await invite({ playerId: "p-gil" })).status).toBe(200);
    expect(db.inviteToken).toEqual([expect.objectContaining({ playerId: "p-gil", clubId: "club-harbour" })]);
  });

  it("refuses a Player who isn't a Member there, even for its Admin or Scorekeeper", async () => {
    db.user.push(user("u-admin", "Ada"), user("u-keeper", "Kee"));
    db.player.push(player("p-gil", null, "Gil", ["club-harbour"]));
    role("u-admin", "admin");
    role("u-keeper", "scorekeeper");

    for (const id of ["u-admin", "u-keeper"]) {
      signInAs(id);
      const res = await invite({ playerId: "p-gil" });
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ error: "You can send an Invite only for a Player in this Club. To bring someone new in, share the Club's Join link." });
    }
    expect(db.inviteToken).toHaveLength(0);
  });

  it("refuses a Player who has left it", async () => {
    db.user.push(user("u-admin", "Ada"));
    role("u-admin", "admin");
    db.clubMember.find((m) => m.playerId === "p-drew")!.leftAt = new Date("2026-12-20");
    signInAs("u-admin");

    expect((await invite()).status).toBe(403);
    expect(db.inviteToken).toHaveLength(0);
  });

  it("doesn't count a Match played together in another Club", async () => {
    db.user.push(user("u-riley", "Riley"));
    db.player.push(player("p-riley", "u-riley", "Riley"));
    match("m1", "u-riley", ["p-riley", "p-a", "p-drew", "p-b"], null, "club-harbour");
    signInAs("u-riley");

    expect((await invite()).status).toBe(403);
    expect(db.inviteToken).toHaveLength(0);
  });
});

describe("who can't", () => {
  it("an Admin or Scorekeeper of another Club, or one marked so only in the account-wide columns (#77)", async () => {
    db.user.push(
      user("u-reese", "Reese"),
      user("u-quinn", "Quinn"),
      user("u-old", "Old", { role: "admin", scorekeeperSince: new Date("2026-12-01") }),
    );
    role("u-reese", "admin", "club-riverside");
    role("u-quinn", "scorekeeper", "club-riverside");

    for (const id of ["u-reese", "u-quinn", "u-old"]) {
      signInAs(id);
      expect((await invite()).status).toBe(403);
    }
    expect(db.inviteToken).toHaveLength(0);
  });

  it("anyone else, and nothing is made", async () => {
    db.user.push(user("u-stranger", "Stan"));
    db.player.push(player("p-stranger", "u-stranger", "Stan"));
    match("m1", "u-other", ["p-a", "p-b", "p-drew", "p-c"]);
    signInAs("u-stranger");

    const res = await invite();

    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({
      error: "You can send an Invite for someone you played with or recorded in a Match.",
    });
    expect(db.inviteToken).toHaveLength(0);
  });

  it("the Recorder of a Match that was made Void", async () => {
    db.user.push(user("u-rec", "Rec"));
    match("m1", "u-rec", ["p-a", "p-b", "p-drew", "p-c"], new Date("2026-12-20"));
    signInAs("u-rec");

    expect((await invite()).status).toBe(403);
    expect(db.inviteToken).toHaveLength(0);
  });

  it("a Guest, even one who recorded and played in a Match with the Player", async () => {
    db.user.push(user("u-guest", "Sam", { guestSince: new Date("2026-12-20") }));
    db.player.push(player("p-guest", "u-guest", "Sam"));
    match("m1", "u-guest", ["p-guest", "p-a", "p-drew", "p-b"]);
    signInAs("u-guest");

    const res = await invite();

    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "A Guest can't send Invites until they add an email." });
    expect(db.inviteToken).toHaveLength(0);
  });

  it("anyone, for a Player who is already Claimed", async () => {
    db.user.push(user("u-admin", "Ada"), user("u-drew", "Drew"));
    role("u-admin", "admin");
    db.player.find((p) => p.id === "p-drew")!.userId = "u-drew";
    db.player.find((p) => p.id === "p-drew")!.claimed = true;
    signInAs("u-admin");

    expect((await invite()).status).toBe(400);
    expect(db.inviteToken).toHaveLength(0);
  });
});

it("sends the optional email with the Player's Match count and the Invite's link", async () => {
  db.user.push(user("u-rec", "Rec"));
  db.player.push(player("p-rec", "u-rec", "Rec"));
  match("m1", "u-rec", ["p-a", "p-b", "p-drew", "p-c"]);
  match("m2", "u-other", ["p-a", "p-drew", "p-b", "p-c"]);
  signInAs("u-rec");

  const res = await invite({ playerId: "p-drew", email: "drew@example.com" });
  const { url } = (await res.json()) as { url: string };

  expect(sendInviteEmail).toHaveBeenCalledWith("drew@example.com", "Rec", "Drew", 2, expect.stringContaining(url));
  expect(db.inviteToken[0]).toMatchObject({ invitedEmail: "drew@example.com" });
});
