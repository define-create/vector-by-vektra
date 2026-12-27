/**
 * A Guest adding an email with the code it was sent (#63, #65). Once the code
 * proves the email, the Guest becomes an ordinary Account, or its work joins
 * the Account that already has that email: its Player becomes that Account's,
 * is merged into the Account's Player, or waits for an Admin when two real
 * histories would be joined. The database is a small in-memory stand-in.
 * Every name and email is made up.
 */

import { NextRequest, after } from "next/server";

jest.mock("next/server", () => ({ ...jest.requireActual("next/server"), after: jest.fn() }));
jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("next/cache", () => ({ revalidateTag: jest.fn() }));
jest.mock("@/lib/email", () => ({ sendMergeNoticeEmail: jest.fn() }));

jest.mock("@/lib/db", () => ({ prisma: {} }));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { sendMergeNoticeEmail } from "@/lib/email";
import { checkEmailLink, issueEmailCode } from "@/lib/services/sign-in";
import { fakePrisma, type Row } from "@/lib/testing/fake-prisma";
import { POST } from "./route";

const { db, reset } = fakePrisma();

const GUEST_ID = "u-guest";
let afterTasks: (() => unknown)[];

function signInAs(id: string | null, guest = true) {
  jest.mocked(getServerSession).mockResolvedValue(id ? ({ user: { id, guest } } as never) : null);
}

async function addEmail(email: string, code: string) {
  const res = await POST(
    new NextRequest("http://localhost/api/account/email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, code }),
    }),
  );
  for (const task of afterTasks.splice(0)) await task();
  return res;
}

/** Sends a code to add this email, and adds it with that code. */
async function addWithCode(email: string) {
  const { code } = await issueEmailCode(email, "add_email");
  return addEmail(email, code);
}

const user = (id: string, more: Partial<Row> = {}): Row => ({
  id,
  email: `${id}@example.com`,
  displayName: id,
  role: "user",
  guestSince: null,
  retiredAt: null,
  deviceSecretHash: null,
  emailVerifiedAt: new Date("2026-01-01"),
  createdAt: new Date("2026-01-01"),
  ...more,
});

const player = (id: string, userId: string | null, displayName: string): Row => ({
  id, userId, displayName, claimed: userId !== null, deletedAt: null,
});

/** A Match with these Players, one per Team plus a made-up partner each. */
function match(id: string, enteredByUserId: string, team1: string, team2: string) {
  db.match.push({ id, enteredByUserId, voidedAt: null });
  for (const [team, pid] of [[1, team1], [1, `${id}-p1`], [2, team2], [2, `${id}-p2`]] as const) {
    db.matchParticipant.push({ id: `${id}-${pid}`, matchId: id, playerId: pid, team });
  }
}

const findUser = (id: string) => db.user.find((u) => u.id === id)!;
const findPlayer = (id: string) => db.player.find((p) => p.id === id)!;

beforeEach(() => {
  jest.clearAllMocks();
  Object.assign(prisma, reset());
  afterTasks = [];
  jest.mocked(after).mockImplementation((task) => {
    afterTasks.push(task as () => unknown);
  });

  signInAs(GUEST_ID);
  db.user.push(user(GUEST_ID, {
    email: "guest-0a1b@guest.invalid",
    displayName: "Riley",
    guestSince: new Date("2026-12-20"),
    deviceSecretHash: "device-hash",
    emailVerifiedAt: null,
  }));
  db.player.push(player("p-guest", GUEST_ID, "Riley"));
  db.clubMember.push({ id: "cm-guest", clubId: "founders-club", playerId: "p-guest" });
});

describe("the code", () => {
  it("must be right, and changes nothing when it isn't", async () => {
    const { code } = await issueEmailCode("riley@example.com", "add_email");
    const wrong = code === "000000" ? "111111" : "000000";

    const res = await addEmail("riley@example.com", wrong);

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "That code didn't work. Check it, or send a new one." });
    expect(findUser(GUEST_ID)).toMatchObject({ guestSince: expect.any(Date), email: "guest-0a1b@guest.invalid" });
  });

  it("must be one sent to add an email: a sign-in code is refused", async () => {
    const { code } = await issueEmailCode("riley@example.com", "sign_in");

    expect((await addEmail("riley@example.com", code)).status).toBe(400);
    expect(findUser(GUEST_ID).guestSince).not.toBeNull();
  });

  it("is only for a Guest still in use", async () => {
    signInAs(null);
    expect((await addWithCode("riley@example.com")).status).toBe(401);

    signInAs(GUEST_ID);
    findUser(GUEST_ID).retiredAt = new Date("2026-12-22");
    expect((await addWithCode("riley@example.com")).status).toBe(403);

    db.user.push(user("u-casey"));
    signInAs("u-casey", false);
    expect((await addWithCode("casey2@example.com")).status).toBe(403);
  });
});

describe("an email no Account has", () => {
  it("goes on the Guest, which becomes an ordinary Account, verified, and keeps its Player", async () => {
    const res = await addWithCode("Riley@Example.com");

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ outcome: "added", message: expect.stringContaining("Your email is added") });
    expect(findUser(GUEST_ID)).toMatchObject({
      email: "riley@example.com",
      guestSince: null,
      deviceSecretHash: null,
      emailVerifiedAt: expect.any(Date),
      retiredAt: null,
    });
    expect(findPlayer("p-guest").userId).toBe(GUEST_ID);
  });

  it("keeps when it stopped being a Guest, so it never counts as a Founder by its date (#91)", async () => {
    await addWithCode("riley@example.com");

    expect(findUser(GUEST_ID).guestUntil).toEqual(expect.any(Date));
  });

  it("signs the phone in again as the ordinary Account, and forgets the Guest's device secret", async () => {
    const res = await addWithCode("riley@example.com");
    const { signInToken } = await res.json();

    expect(await checkEmailLink(signInToken)).toMatchObject({ id: GUEST_ID, email: "riley@example.com", guest: false });
    expect(res.headers.get("set-cookie")).toMatch(/vector_guest=;/);
  });
});

describe("an email whose Account has no Player", () => {
  beforeEach(() => db.user.push(user("u-riley", { email: "riley@example.com" })));

  it("makes the Guest's Player the Account's, with the Guest's Matches, and retires the Guest", async () => {
    match("m1", GUEST_ID, "p-guest", "p-kit");

    const res = await addWithCode("riley@example.com");

    expect(await res.json()).toMatchObject({ outcome: "player_moved", message: expect.stringContaining("Riley is now its Player") });
    expect(findPlayer("p-guest").userId).toBe("u-riley");
    expect(db.match[0].enteredByUserId).toBe("u-riley");
    expect(findUser(GUEST_ID).retiredAt).toEqual(expect.any(Date));
  });

  it("signs the phone in to that Account", async () => {
    const { signInToken } = await (await addWithCode("riley@example.com")).json();

    expect(await checkEmailLink(signInToken)).toMatchObject({ id: "u-riley", guest: false });
  });

  it("tells the Account's email when the Player it got has Matches, and not when it has none", async () => {
    await addWithCode("riley@example.com");
    expect(sendMergeNoticeEmail).not.toHaveBeenCalled();

    // Another Guest, this time with a Match.
    db.user.push(user("u-guest-2", { email: "guest-2@guest.invalid", guestSince: new Date("2026-12-21") }));
    db.player.push(player("p-guest-2", "u-guest-2", "Riley P"));
    db.player.find((p) => p.id === "p-guest")!.deletedAt = new Date(); // the Account's Player is gone again
    match("m1", "u-guest-2", "p-guest-2", "p-kit");
    signInAs("u-guest-2");

    await addWithCode("riley@example.com");

    expect(sendMergeNoticeEmail).toHaveBeenCalledWith({ email: "riley@example.com", keptName: "Riley P", mergedName: "Riley P" });
  });
});

describe("two codes checked at the same moment", () => {
  it("lets only one of them move the Guest", async () => {
    db.user.push(user("u-riley", { email: "riley@example.com" }));
    db.player.push(player("p-riley", "u-riley", "Riley Park"));
    match("m1", GUEST_ID, "p-guest", "p-kit");

    const answers = await Promise.all([addWithCode("casey@example.com"), addWithCode("riley@example.com")]);

    expect(answers.map((r) => r.status).sort()).toEqual([200, 409]);
    const guest = findUser(GUEST_ID);
    // Either it became an ordinary Account, or it was retired into Riley's: never both.
    expect(guest.guestSince === null).not.toBe(guest.retiredAt instanceof Date);
  });
});

describe("an email whose Account has a Player", () => {
  beforeEach(() => {
    db.user.push(user("u-riley", { email: "riley@example.com" }));
    db.player.push(player("p-riley", "u-riley", "Riley Park"));
    db.clubMember.push({ id: "cm-riley", clubId: "other-club", playerId: "p-riley" });
    match("m-old", "u-riley", "p-riley", "p-sam");
  });

  it("signs the phone in to the Account when the Guest played and recorded nothing, and retires the Guest", async () => {
    const res = await addWithCode("riley@example.com");
    const body = await res.json();

    expect(body).toMatchObject({ outcome: "signed_in", message: expect.stringContaining("you're now signed in to it") });
    expect(await checkEmailLink(body.signInToken)).toMatchObject({ id: "u-riley" });
    expect(findUser(GUEST_ID).retiredAt).toEqual(expect.any(Date));
    // The empty Player goes; its Club membership passes to the Account's Player.
    expect(findPlayer("p-guest").deletedAt).toEqual(expect.any(Date));
    expect(db.clubMember.find((m) => m.id === "cm-guest")!.playerId).toBe("p-riley");
    expect(sendMergeNoticeEmail).not.toHaveBeenCalled();
  });

  it("hands the Guest back, unchanged, when the merge is refused", async () => {
    // The Account's Player was merged away a moment ago.
    jest.spyOn(prisma.player, "findUnique").mockImplementation((async ({ where }: { where: { id: string } }) =>
      where.id === "p-riley" ? { ...findPlayer("p-riley"), deletedAt: new Date() } : findPlayer(where.id)) as never);

    const res = await addWithCode("riley@example.com");

    expect(res.status).toBe(409);
    expect(findUser(GUEST_ID)).toMatchObject({ retiredAt: null, deviceSecretHash: "device-hash" });
  });

  it("merges a Player the Guest made into the Account's, gives the Account its recorded Matches, and retires the Guest", async () => {
    match("m1", GUEST_ID, "p-guest", "p-kit");

    const res = await addWithCode("riley@example.com");

    expect(await res.json()).toMatchObject({
      outcome: "merged",
      message: expect.stringContaining("your Matches as Riley are now Riley Park's"),
    });
    expect(db.matchParticipant.find((p) => p.matchId === "m1" && p.team === 1 && p.playerId !== "m1-p1")!.playerId).toBe("p-riley");
    expect(findPlayer("p-guest").deletedAt).toEqual(expect.any(Date));
    expect(db.match.find((m) => m.id === "m1")!.enteredByUserId).toBe("u-riley");
    expect(findUser(GUEST_ID).retiredAt).toEqual(expect.any(Date));
    expect(db.mergeRequest).toHaveLength(0);
  });

  it("tells the Account's email after a merge", async () => {
    match("m1", GUEST_ID, "p-guest", "p-kit");

    await addWithCode("riley@example.com");

    expect(sendMergeNoticeEmail).toHaveBeenCalledWith({ email: "riley@example.com", keptName: "Riley Park", mergedName: "Riley" });
  });

  it("asks an Admin instead when the two Players played in the same Match, and merges nothing", async () => {
    match("m1", GUEST_ID, "p-guest", "p-riley");
    db.clubMember.push({ id: "cm-riley", clubId: "founders-club", playerId: "p-riley" });

    const res = await addWithCode("riley@example.com");
    const body = await res.json();

    expect(body).toMatchObject({ outcome: "review", message: expect.stringContaining("played in the same Match") });
    expect(db.mergeRequest).toEqual([
      expect.objectContaining({
        keepUserId: "u-riley", keepPlayerId: "p-riley", mergeUserId: GUEST_ID, mergePlayerId: "p-guest",
        inviteClaimed: false, clubId: "founders-club",
      }),
    ]);
    expect(db.mergeRequest[0].reason).not.toMatch(/Riley/);
    expect(findPlayer("p-guest").deletedAt).toBeNull();
    expect(db.matchParticipant.filter((p) => p.playerId === "p-guest")).toHaveLength(1);
    expect(sendMergeNoticeEmail).not.toHaveBeenCalled();
    // Meanwhile the phone uses the Account.
    expect(await checkEmailLink(body.signInToken)).toMatchObject({ id: "u-riley" });
  });

  it("keeps the Guest as Recorder of its Matches while an Admin decides, and forgets its device secret", async () => {
    match("m1", GUEST_ID, "p-guest", "p-riley");
    db.clubMember.push({ id: "cm-riley", clubId: "founders-club", playerId: "p-riley" });

    expect(await (await addWithCode("riley@example.com")).json()).toMatchObject({ outcome: "review" });
    expect(db.match.find((m) => m.id === "m1")!.enteredByUserId).toBe(GUEST_ID);
    expect(findUser(GUEST_ID)).toMatchObject({ retiredAt: expect.any(Date), deviceSecretHash: null });
  });

  it("asks the Vector Team when the two Players aren't Members of the same Club (#82)", async () => {
    match("m1", GUEST_ID, "p-guest", "p-riley");
    db.clubMember.push({ id: "cm-riley", clubId: "club-harbour", playerId: "p-riley" });

    expect(await (await addWithCode("riley@example.com")).json()).toMatchObject({ outcome: "review" });
    expect(db.mergeRequest).toEqual([expect.objectContaining({ keepPlayerId: "p-riley", clubId: null })]);
  });

  describe("when the Guest claimed its Player with an Invite", () => {
    beforeEach(() => {
      db.inviteToken.push({ id: "inv-1", playerId: "p-guest", claimedByUserId: GUEST_ID, claimedAt: new Date("2026-12-21") });
      match("m1", "u-kit", "p-guest", "p-kit");
    });

    it("asks an Admin whether they're the same person when the Account's Player has history, and joins nothing", async () => {
      match("m-guest-recorded", GUEST_ID, "p-guest", "p-lou");
      const res = await addWithCode("riley@example.com");
      const body = await res.json();

      expect(body).toMatchObject({ outcome: "review", message: expect.stringContaining("An Admin will check whether Riley is also you") });
      expect(db.mergeRequest).toEqual([
        expect.objectContaining({ keepPlayerId: "p-riley", mergePlayerId: "p-guest", mergeUserId: GUEST_ID, inviteClaimed: true }),
      ]);
      expect(findPlayer("p-guest")).toMatchObject({ deletedAt: null, userId: GUEST_ID });
      expect(sendMergeNoticeEmail).not.toHaveBeenCalled();
      expect(db.match.find((m) => m.id === "m-guest-recorded")!.enteredByUserId).toBe(GUEST_ID);
      expect(await checkEmailLink(body.signInToken)).toMatchObject({ id: "u-riley" });
    });

    it("merges as usual when the Account's Player has no history", async () => {
      db.matchParticipant = db.matchParticipant.filter((p) => p.playerId !== "p-riley");

      expect(await (await addWithCode("riley@example.com")).json()).toMatchObject({ outcome: "merged" });
      expect(db.mergeRequest).toHaveLength(0);
    });

    it("still asks when the Invite's Player was merged into the Guest's own Player", async () => {
      db.inviteToken[0]!.playerId = "p-invited";
      db.player.push({ ...player("p-invited", null, "Riley L"), deletedAt: new Date("2026-12-21") });

      expect(await (await addWithCode("riley@example.com")).json()).toMatchObject({ outcome: "review" });
      expect(db.mergeRequest).toEqual([expect.objectContaining({ mergePlayerId: "p-guest", inviteClaimed: true })]);
    });

    it("asks only once while the request waits", async () => {
      await addWithCode("riley@example.com");
      findUser(GUEST_ID).retiredAt = null; // as if the Guest tried again

      await addWithCode("riley@example.com");

      expect(db.mergeRequest).toHaveLength(1);
    });
  });
});

describe("a Player that came from an Invite the Account made itself (#66, #67)", () => {
  // Whoever made an Invite signed out, opened it as a Guest, and now adds
  // their own email: the Player must not reach their Account that way.
  const SELF_MADE = "Your Account made the Invite this Player came from, so it can't join your Account. Ask an Admin.";

  beforeEach(() => {
    db.inviteToken.push({ id: "inv-1", playerId: "p-guest", invitedByUserId: "u-riley", claimedByUserId: GUEST_ID, claimedAt: new Date("2026-12-21") });
    match("m1", "u-kit", "p-guest", "p-kit");
  });

  it("is refused when the Account has no Player, and the Guest is handed back unchanged", async () => {
    db.user.push(user("u-riley", { email: "riley@example.com" }));

    const res = await addWithCode("riley@example.com");

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: SELF_MADE });
    expect(findPlayer("p-guest").userId).toBe(GUEST_ID);
    expect(findUser(GUEST_ID)).toMatchObject({ retiredAt: null, guestSince: expect.any(Date) });
    expect(db.match[0].enteredByUserId).toBe("u-kit");
  });

  it("is refused when the Account's Player has no Matches, and nothing is merged", async () => {
    db.user.push(user("u-riley", { email: "riley@example.com" }));
    db.player.push(player("p-riley", "u-riley", "Riley Lane"));

    const res = await addWithCode("riley@example.com");

    expect(res.status).toBe(409);
    expect(findPlayer("p-guest")).toMatchObject({ userId: GUEST_ID, deletedAt: null });
    expect(findUser(GUEST_ID).retiredAt).toBeNull();
  });
});
