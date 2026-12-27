/**
 * @jest-environment node
 *
 * Club merge (#86): Club B absorbed into Club A, made directly by an Admin of
 * both or the Vector Team, or asked for by B's Admin and accepted by A's.
 * The data is in memory. Every name is made up.
 */

import { NextRequest } from "next/server";

jest.mock("@/lib/db", () => ({ prisma: {} }));
jest.mock("@/lib/admin-access", () => ({ signedInAdmin: jest.fn() }));
jest.mock("next/cache", () => ({ revalidateTag: jest.fn() }));
jest.mock("@/lib/services/recompute", () => ({ runRecompute: jest.fn() }));
jest.mock("@/lib/email", () => ({
  sendClubMergedEmail: jest.fn(async () => true),
  sendClubMergeRequestEmail: jest.fn(async () => true),
}));

import { prisma } from "@/lib/db";
import { signedInAdmin } from "@/lib/admin-access";
import { runRecompute } from "@/lib/services/recompute";
import { sendClubMergedEmail, sendClubMergeRequestEmail } from "@/lib/email";
import { fakePrisma, type Row } from "@/lib/testing/fake-prisma";
import { TEST_BADGES } from "@/lib/testing/honours-list";
import { clubsOf } from "@/lib/services/open-club";
import { databaseSourceFor } from "@/lib/screen-data/database";
import { clubForJoinToken, currentJoinLink, replaceJoinLink, tokenFromJoinLink } from "@/lib/services/join-link";
import { computeMatchFingerprint } from "@/lib/services/matchFingerprint";
import { CLOSED_CLUB_MESSAGE } from "@/lib/services/closed-club";
import { markMergeNoticesSeen, CLUB_MERGE_REFUSALS, unseenMergeNotices } from "@/lib/services/club-merge";
import { ALREADY_ASKED, EMAIL_NEEDED, GET as readMerge, POST as merge } from "./route";
import { ANSWERED, POST as answer } from "./[id]/route";

const A = "club-harbour"; // keeps its name and link
const B = "club-pier"; // absorbed
const fake = fakePrisma();

process.env.NEXTAUTH_SECRET = "a-test-secret";

function actAs(userId: string, clubId: string, more: { vectorTeam?: boolean; closed?: boolean } = {}) {
  jest.mocked(signedInAdmin).mockResolvedValue({ userId, clubId, vectorTeam: false, closed: false, ...more });
}

function club(id: string, name: string, timeZone = "America/New_York") {
  fake.db.club.push({
    id, name, timeZone, createdAt: new Date("2026-11-01"), closedAt: null, deletedAt: null,
    mergedIntoId: null, mergedAt: null, joinTokenHash: null, joinTokenReplacedAt: null, joinLinkSharedAt: null,
  });
}

/** An Account with a Player, a Member of the given Clubs, Admin of some. */
function person(id: string, name: string, clubs: string[], directTargets: string[] = [], more: Partial<Row> = {}) {
  fake.db.user.push({
    id, displayName: name, email: `${name.toLowerCase()}@example.test`, handle: name.toLowerCase(),
    openClubId: clubs[0] ?? null, vectorTeamSince: null, guestSince: null, retiredAt: null, ...more,
  });
  fake.db.player.push({ id: `p-${id}`, userId: id, displayName: name, deletedAt: null });
  for (const c of clubs) fake.db.clubMember.push({ id: `cm-${c}-${id}`, clubId: c, playerId: `p-${id}`, leftAt: null });
  for (const c of directTargets) fake.db.clubRole.push({ id: `r-${c}-${id}`, clubId: c, userId: id, role: "admin", grantedByUserId: null });
}

/** A doubles Match in a Club, 11–7, with its Games and fingerprint as recorded there. */
function match(id: string, clubId: string, players: [string, string, string, string], date: string, more: Partial<Row> = {}) {
  const [a, b, c, d] = players;
  fake.db.match.push({ id, clubId, matchDate: new Date(date), voidedAt: null, tag: null, fingerprint: `old-${id}`, ...more });
  [a, b].forEach((p, i) => fake.db.matchParticipant.push({ id: `${id}-1${i}`, matchId: id, playerId: p, team: 1 }));
  [c, d].forEach((p, i) => fake.db.matchParticipant.push({ id: `${id}-2${i}`, matchId: id, playerId: p, team: 2 }));
  fake.db.game.push({ id: `${id}-g`, matchId: id, gameOrder: 1, team1Score: 11, team2Score: 7 });
}

const post = (body: unknown) =>
  merge(new NextRequest("http://localhost/api/admin/club/merge", { method: "POST", body: JSON.stringify(body) }));
const respond = (id: string, action: string) =>
  answer(new NextRequest(`http://localhost/api/admin/club/merge/${id}`, { method: "POST", body: JSON.stringify({ action }) }), {
    params: Promise.resolve({ id }),
  });
const row = (table: keyof typeof fake.db, id: string) => fake.db[table].find((r) => r.id === id)!;
const linkOf = async (clubId: string) => (await currentJoinLink(prisma as never, clubId, new Date("2026-12-01")))!.url;

beforeEach(() => {
  jest.clearAllMocks();
  Object.assign(prisma, fake.reset());
  club(A, "Harbour Paddlers");
  club(B, "Pier Smashers", "Europe/London");
  person("u-alex", "Alex", [A], [A]); // A's Admin
  person("u-blake", "Blake", [B], [B]); // B's Admin
  person("u-casey", "Casey", [A, B]); // in both
  person("u-drew", "Drew", [B], [], { guestSince: new Date("2026-11-02"), email: "guest-drew@guest.invalid" });
  fake.db.player.push({ id: "p-ellis", userId: null, displayName: "Ellis", deletedAt: null }); // Unclaimed, in B
  fake.db.clubMember.push({ id: "cm-ellis", clubId: B, playerId: "p-ellis", leftAt: null });
});

describe("merging directly", () => {
  beforeEach(() => {
    fake.db.clubRole.push({ id: "r-A-blake", clubId: A, userId: "u-blake", role: "admin", grantedByUserId: null });
    actAs("u-blake", B);
  });

  it("previews what moves before the Club merge", async () => {
    match("m1", B, ["p-u-blake", "p-u-casey", "p-u-drew", "p-ellis"], "2026-12-05T18:00:00Z");
    fake.db.event.push({ id: "e1", clubId: B, name: "Friday Night", nameKey: "friday night" });

    const res = await post({ clubId: A, preview: true });

    expect(await res.json()).toEqual({
      from: { id: B, name: "Pier Smashers" },
      into: { id: A, name: "Harbour Paddlers" },
      moves: { matches: 1, events: 1, members: 4, roles: 1, reviews: 0 },
      direct: true,
    });
    expect(row("club", B).mergedIntoId).toBeNull();
  });

  it("moves Matches, Events, Members, roles and waiting reviews in one transaction", async () => {
    match("m1", B, ["p-u-blake", "p-u-casey", "p-u-drew", "p-ellis"], "2026-12-05T18:00:00Z");
    match("m-void", B, ["p-u-blake", "p-u-casey", "p-u-drew", "p-ellis"], "2026-12-04T18:00:00Z", { voidedAt: new Date("2026-12-04") });
    fake.db.event.push({ id: "e1", clubId: B, name: "Friday Night", nameKey: "friday night" });
    fake.db.rosterEntry.push({ id: "re1", eventId: "e1", playerId: "p-ellis" });
    fake.db.clubRole.push({ id: "r-B-casey", clubId: B, userId: "u-casey", role: "scorekeeper", grantedByUserId: "u-blake" });
    fake.db.mergeRequest.push({ id: "mr1", clubId: B, decidedAt: null });
    fake.db.mergeRequest.push({ id: "mr-old", clubId: B, decidedAt: new Date("2026-12-01") });
    fake.db.user.find((u) => u.id === "u-drew")!.openClubId = B;

    const res = await post({ clubId: A });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ outcome: "merged", intoClubId: A });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(row("match", "m1").clubId).toBe(A);
    expect(row("match", "m-void").clubId).toBe(A);
    expect(row("event", "e1").clubId).toBe(A);
    expect(row("rosterEntry", "re1").eventId).toBe("e1");
    // One membership in A each; Casey was in both.
    const inA = fake.db.clubMember.filter((m) => m.clubId === A && !m.leftAt).map((m) => m.playerId).sort();
    expect(inA).toEqual(["p-ellis", "p-u-alex", "p-u-blake", "p-u-casey", "p-u-drew"]);
    expect(fake.db.clubMember.filter((m) => m.clubId === B && !m.leftAt)).toEqual([]);
    // Roles combined: Blake was already an Admin of A, and isn't twice.
    const rolesInA = fake.db.clubRole.filter((r) => r.clubId === A).map((r) => `${r.userId}:${r.role}`).sort();
    expect(rolesInA).toEqual(["u-alex:admin", "u-blake:admin", "u-casey:scorekeeper"]);
    expect(fake.db.clubRole.filter((r) => r.clubId === B)).toEqual([]);
    expect(row("mergeRequest", "mr1").clubId).toBe(A);
    expect(row("mergeRequest", "mr-old").clubId).toBe(B);
    // B is kept, marked as merged, and nobody has it open.
    expect(row("club", B)).toMatchObject({ mergedIntoId: A, mergedAt: expect.any(Date), name: "Pier Smashers" });
    expect(row("user", "u-drew").openClubId).toBe(A);
    expect(row("club", A)).toMatchObject({ name: "Harbour Paddlers", timeZone: "America/New_York" });
    expect(fake.db.auditEvent.map((a) => a.actionType)).toEqual(["merge_club"]);
  });

  it("shows B's Honours in A afterwards, keeping A's where both have one (#90)", async () => {
    fake.db.badge.push(...TEST_BADGES.map((b) => ({ ...b })));
    const honour = (id: string, playerId: string, badgeId: string, clubId: string) =>
      fake.db.givenBadge.push({ id, playerId, badgeId, clubId, givenAt: new Date("2026-12-01"), takenBackAt: null });
    honour("g-b-improved", "p-ellis", "honour_most_improved", B);
    honour("g-b-sport", "p-ellis", "honour_good_sport", B);
    honour("g-a-improved", "p-ellis", "honour_most_improved", A);
    honour("g-b-champion", "p-u-casey", "honour_club_champion", B);
    honour("g-a-champion", "p-u-alex", "honour_club_champion", A);

    await post({ clubId: A });

    const shown = await databaseSourceFor(A).badgesShown(["p-ellis", "p-u-alex", "p-u-casey"]);
    const names = Object.fromEntries([...shown].map(([id, badges]) => [id, badges.map((b) => b.name)]));
    expect(names).toEqual({ "p-ellis": ["Most Improved", "Good Sport"], "p-u-alex": ["Club Champion"] });
    expect(row("givenBadge", "g-a-improved").takenBackAt).toBeNull();
    expect(row("givenBadge", "g-b-improved").takenBackAt).toEqual(expect.any(Date));
    // Each one taken back is in the Audit Log, in A, as a merge took it back.
    const takenBack = fake.db.auditEvent.filter((a) => a.actionType === "take_back_honour");
    expect(takenBack.map((a) => [a.entityId, a.clubId, a.metadata])).toEqual([
      ["p-ellis", A, { name: "Most Improved", byMerge: true }],
      ["p-u-casey", A, { name: "Club Champion", byMerge: true }],
    ]);
  });

  it("moves B's unused Invites to A, so they still work, and leaves used ones", async () => {
    fake.db.inviteToken.push({ id: "inv-open", clubId: B, claimedAt: null });
    fake.db.inviteToken.push({ id: "inv-used", clubId: B, claimedAt: new Date("2026-12-01") });

    expect((await post({ clubId: A })).status).toBe(200);

    expect(row("inviteToken", "inv-open").clubId).toBe(A);
    expect(row("inviteToken", "inv-used").clubId).toBe(B);
  });

  it("leaves Ratings as they were", async () => {
    match("m1", B, ["p-u-blake", "p-u-casey", "p-u-drew", "p-ellis"], "2026-12-05T18:00:00Z");
    fake.db.ratingSnapshot.push({ id: "rs1", matchId: "m1", playerId: "p-ellis", ratingAfter: 1012 });
    const before = JSON.stringify([fake.db.ratingSnapshot, fake.db.matchParticipant, fake.db.game]);

    await post({ clubId: A });

    expect(JSON.stringify([fake.db.ratingSnapshot, fake.db.matchParticipant, fake.db.game])).toBe(before);
    expect(runRecompute).not.toHaveBeenCalled();
  });

  it("works moved fingerprints out again with A's Club Days, leaving one that clashes empty", async () => {
    // 23:30 in New York is already the next day in London.
    const date = "2026-12-06T04:30:00Z";
    match("m1", B, ["p-u-blake", "p-u-casey", "p-u-drew", "p-ellis"], date);
    match("m2", B, ["p-u-alex", "p-u-casey", "p-u-drew", "p-ellis"], date);
    const fingerprintInA = computeMatchFingerprint(["p-u-alex", "p-u-casey"], ["p-u-drew", "p-ellis"], new Date(date), [{ team1Score: 11, team2Score: 7 }], "America/New_York");
    match("m-a", A, ["p-u-alex", "p-u-casey", "p-u-drew", "p-ellis"], date, { fingerprint: fingerprintInA });

    await post({ clubId: A });

    expect(row("match", "m1").fingerprint).toBe(
      computeMatchFingerprint(["p-u-blake", "p-u-casey"], ["p-u-drew", "p-ellis"], new Date(date), [{ team1Score: 11, team2Score: 7 }], "America/New_York"),
    );
    expect(row("match", "m1").fingerprint).toContain("2026-12-05");
    expect(row("match", "m2").fingerprint).toBeNull();
    expect(row("match", "m-a").fingerprint).toBe(fingerprintInA);
  });

  it("renames a B Tag that A already has, on its Matches too", async () => {
    fake.db.event.push({ id: "e-a", clubId: A, name: "Friday Night", nameKey: "friday night" });
    fake.db.event.push({ id: "e-b", clubId: B, name: "Friday Night", nameKey: "friday night" });
    match("m1", B, ["p-u-blake", "p-u-casey", "p-u-drew", "p-ellis"], "2026-12-05T18:00:00Z", { tag: "Friday Night" });
    match("m-a", A, ["p-u-alex", "p-u-casey", "p-u-drew", "p-ellis"], "2026-12-05T18:00:00Z", { tag: "Friday Night" });

    await post({ clubId: A });

    expect(row("event", "e-b")).toMatchObject({ clubId: A, name: "Friday Night (Pier Smashers)", nameKey: "friday night (pier smashers)" });
    expect(row("event", "e-a").name).toBe("Friday Night");
    expect(row("match", "m1").tag).toBe("Friday Night (Pier Smashers)");
    expect(row("match", "m-a").tag).toBe("Friday Night");
  });

  it("tells B's Members once in the app, and by email those with one", async () => {
    await post({ clubId: A });

    // Not Blake, who made it; Drew is a Guest, so only in the app.
    const notices = fake.db.clubMergeNotice.map((n) => `${n.userId}:${n.fromClubId}>${n.intoClubId}`).sort();
    expect(notices).toEqual([`u-casey:${B}>${A}`, `u-drew:${B}>${A}`]);
    expect(sendClubMergedEmail).toHaveBeenCalledTimes(1);
    expect(sendClubMergedEmail).toHaveBeenCalledWith({ email: "casey@example.test", fromName: "Pier Smashers", intoName: "Harbour Paddlers" });

    expect(await unseenMergeNotices(prisma as never, "u-casey")).toEqual([{ fromName: "Pier Smashers", intoName: "Harbour Paddlers" }]);
    await markMergeNoticesSeen(prisma as never, "u-casey", new Date());
    expect(await unseenMergeNotices(prisma as never, "u-casey")).toEqual([]);
  });

  it("takes B off every list of Clubs, the Vector Team's too", async () => {
    person("u-vt", "Vesna", [], [], { vectorTeamSince: new Date("2026-01-01") });
    await post({ clubId: A });
    expect(await clubsOf(prisma as never, "u-blake")).toEqual([{ id: A, name: "Harbour Paddlers" }]);
    expect((await clubsOf(prisma as never, "u-vt")).map((c) => c.id)).toEqual([A]);
  });

  it("withdraws other waiting requests that involve B", async () => {
    club("club-dock", "Dock Dinkers");
    fake.db.clubMergeRequest.push({ id: "q-in", fromClubId: "club-dock", intoClubId: B, requestedByUserId: "u-casey", createdAt: new Date(), decidedAt: null, outcome: null });

    await post({ clubId: A });

    expect(row("clubMergeRequest", "q-in")).toMatchObject({ outcome: "withdrawn", decidedAt: expect.any(Date) });
  });
});

describe("asking, accepting and declining", () => {
  it("asks A's Admins when B's Admin isn't one of them, and moves nothing yet", async () => {
    actAs("u-blake", B);
    const link = await linkOf(A);

    const preview = await post({ link, preview: true });
    expect(await preview.json()).toMatchObject({ into: { id: A }, direct: false });

    const res = await post({ link });
    expect(await res.json()).toEqual({ outcome: "asked" });
    expect(fake.db.clubMergeRequest).toEqual([
      expect.objectContaining({ fromClubId: B, intoClubId: A, requestedByUserId: "u-blake", decidedAt: null }),
    ]);
    expect(row("club", B).mergedIntoId).toBeNull();
    expect(sendClubMergeRequestEmail).toHaveBeenCalledWith({ email: "alex@example.test", fromName: "Pier Smashers", intoName: "Harbour Paddlers" });

    const again = await post({ link });
    expect(again.status).toBe(409);
    expect((await again.json()).error).toBe(ALREADY_ASKED);
  });

  it("shows the request to A's Admins, and accepting it makes the Club merge", async () => {
    actAs("u-blake", B);
    await post({ link: await linkOf(A) });
    const id = fake.db.clubMergeRequest[0].id;

    actAs("u-alex", A);
    const state = await (await readMerge()).json();
    expect(state.incoming).toEqual([
      expect.objectContaining({ id, club: { id: B, name: "Pier Smashers" }, requestedBy: "Blake", moves: expect.objectContaining({ members: 4 }) }),
    ]);

    const res = await respond(id, "accept");
    expect(await res.json()).toEqual({ outcome: "merged" });
    expect(row("club", B).mergedIntoId).toBe(A);
    expect(row("clubMergeRequest", id)).toMatchObject({ outcome: "accepted", decidedByUserId: "u-alex" });
    expect(fake.db.clubRole.find((r) => r.clubId === A && r.userId === "u-blake")?.role).toBe("admin");
  });

  it("declines a request, which can't then be accepted", async () => {
    actAs("u-blake", B);
    await post({ link: await linkOf(A) });
    const id = fake.db.clubMergeRequest[0].id;

    actAs("u-alex", A);
    expect(await (await respond(id, "decline")).json()).toEqual({ outcome: "declined" });
    const late = await respond(id, "accept");
    expect(late.status).toBe(409);
    expect((await late.json()).error).toBe(ANSWERED);
    expect(row("club", B).mergedIntoId).toBeNull();
  });

  it("lets B's Admin withdraw a request, which can't then be accepted", async () => {
    actAs("u-blake", B);
    await post({ link: await linkOf(A) });
    const id = fake.db.clubMergeRequest[0].id;
    expect((await (await readMerge()).json()).asked).toMatchObject({ id, club: { id: A, name: "Harbour Paddlers" } });

    expect(await (await respond(id, "withdraw")).json()).toEqual({ outcome: "withdrawn" });

    actAs("u-alex", A);
    expect((await respond(id, "accept")).status).toBe(409);
    expect(row("club", B).mergedIntoId).toBeNull();
  });

  it("answers only from the right Club: B can't accept its own request", async () => {
    actAs("u-blake", B);
    await post({ link: await linkOf(A) });
    expect((await respond(fake.db.clubMergeRequest[0].id, "accept")).status).toBe(404);
  });

  it("offers the Vector Team every open Club to merge into, and an Admin only their own", async () => {
    person("u-vt", "Vesna", [], [], { vectorTeamSince: new Date("2026-01-01") });
    club("club-dock", "Dock Dinkers");
    row("club", "club-dock").closedAt = new Date("2026-12-01");
    actAs("u-vt", B, { vectorTeam: true });
    expect((await (await readMerge()).json()).directTargets).toEqual([{ id: A, name: "Harbour Paddlers" }]);

    actAs("u-blake", B);
    expect((await (await readMerge()).json()).directTargets).toEqual([]);
  });

  it("lets the Vector Team merge any two Clubs with a link", async () => {
    person("u-vt", "Vesna", [], [], { vectorTeamSince: new Date("2026-01-01") });
    actAs("u-vt", B, { vectorTeam: true });
    expect(await (await post({ link: await linkOf(A) })).json()).toEqual({ outcome: "merged", intoClubId: A });
    expect(row("club", B).mergedIntoId).toBe(A);
  });
});

describe("refusals", () => {
  it("refuses a Guest asking or accepting: a Club merge needs an email", async () => {
    fake.db.user.find((u) => u.id === "u-blake")!.guestSince = new Date("2026-11-02");
    actAs("u-blake", B);
    const res = await post({ link: await linkOf(A) });
    expect(res.status).toBe(403);
    expect((await res.json()).message).toBe(EMAIL_NEEDED);

    fake.db.clubMergeRequest.push({ id: "q1", fromClubId: B, intoClubId: A, requestedByUserId: "u-casey", createdAt: new Date(), decidedAt: null, outcome: null });
    fake.db.user.find((u) => u.id === "u-alex")!.guestSince = new Date("2026-11-02");
    actAs("u-alex", A);
    expect((await respond("q1", "accept")).status).toBe(403);
    expect(row("club", B).mergedIntoId).toBeNull();
  });

  it("refuses a wrong link and a replaced one", async () => {
    actAs("u-blake", B);
    expect((await post({ link: "https://example.test/join/not-a-real-token" })).status).toBe(404);

    const old = await linkOf(A);
    await replaceJoinLink(prisma as never, A, new Date("2026-12-02"));
    expect((await post({ link: old })).status).toBe(404);
    expect(fake.db.clubMergeRequest).toEqual([]);
  });

  it("refuses this Club's own link, the Founders Club joining another, and closed Clubs", async () => {
    actAs("u-blake", B);
    expect((await (await post({ link: await linkOf(B) })).json()).error).toBe(CLUB_MERGE_REFUSALS.same_club);

    club("founders-club", "Founders");
    actAs("u-blake", "founders-club");
    expect((await (await post({ link: await linkOf(A) })).json()).error).toBe(CLUB_MERGE_REFUSALS.founders);

    actAs("u-blake", B, { closed: true });
    expect((await (await post({ link: await linkOf(A) })).json()).message).toBe(CLOSED_CLUB_MESSAGE);

    actAs("u-blake", B);
    const link = await linkOf(A);
    row("club", A).closedAt = new Date("2026-12-03");
    expect((await post({ link })).status).toBe(404); // a closed Club's link doesn't work
  });

  it("refuses a Club given by id that this Account isn't an Admin of", async () => {
    actAs("u-blake", B);
    expect((await post({ clubId: A })).status).toBe(404);
  });
});

describe("B's old join link", () => {
  it("joins A after the Club merge, until A's link is replaced", async () => {
    const oldLink = await linkOf(B);
    await linkOf(A);
    fake.db.clubRole.push({ id: "r-A-blake", clubId: A, userId: "u-blake", role: "admin", grantedByUserId: null });
    actAs("u-blake", B);
    await post({ clubId: A });

    expect(await clubForJoinToken(prisma as never, tokenFromJoinLink(oldLink))).toEqual({ id: A, name: "Harbour Paddlers" });

    await replaceJoinLink(prisma as never, A, new Date(Date.now() + 1000));
    expect(await clubForJoinToken(prisma as never, tokenFromJoinLink(oldLink))).toBeNull();
  });

  it("joins A even when A had no link before the Club merge", async () => {
    const oldLink = await linkOf(B);
    fake.db.clubRole.push({ id: "r-A-blake", clubId: A, userId: "u-blake", role: "admin", grantedByUserId: null });
    actAs("u-blake", B);
    await post({ clubId: A });
    await currentJoinLink(prisma as never, A, new Date(Date.now() + 1000));

    expect(await clubForJoinToken(prisma as never, tokenFromJoinLink(oldLink))).toEqual({ id: A, name: "Harbour Paddlers" });
  });
});
