/**
 * @jest-environment node
 *
 * After a Club merge (#87): same-name Players become merge review requests
 * for the kept Club's Admins, and Matches recorded twice are listed for them,
 * at the Club merge and after each approved merge review. Nothing is merged or
 * Voided on its own. The data is in memory. Every name is made up.
 */

import { NextRequest } from "next/server";

jest.mock("@/lib/db", () => ({ prisma: {} }));
jest.mock("@/lib/admin-access", () => ({ ...jest.requireActual("@/lib/admin-access"), signedInAdmin: jest.fn() }));
jest.mock("next/cache", () => ({ revalidateTag: jest.fn() }));
jest.mock("@/lib/services/recompute", () => ({ runRecompute: jest.fn(async () => ({ status: "completed" })) }));
jest.mock("@/lib/email", () => ({ sendClubMergedEmail: jest.fn(async () => true), sendClubMergeRequestEmail: jest.fn(async () => true) }));

import { prisma } from "@/lib/db";
import { signedInAdmin } from "@/lib/admin-access";
import { runRecompute } from "@/lib/services/recompute";
import { fakePrisma, type Row } from "@/lib/testing/fake-prisma";
import { REVIEW_REASONS } from "@/lib/services/merge-requests";
import { findRecordedTwice } from "@/lib/services/recorded-twice";
import { POST as merge } from "../club/merge/route";
import { POST as decide } from "../merge-requests/[id]/route";
import { POST as voidMatch } from "../matches/[id]/void/route";
import { GET as listPairs } from "./route";
import { POST as keep } from "./[id]/route";

const A = "club-harbour"; // kept
const B = "club-pier"; // absorbed
const fake = fakePrisma();

function club(id: string, name: string) {
  fake.db.club.push({
    id, name, timeZone: "America/New_York", createdAt: new Date("2026-11-01"), closedAt: null, deletedAt: null,
    mergedIntoId: null, mergedAt: null, joinTokenHash: null, joinTokenReplacedAt: null,
  });
}

function account(id: string, name: string) {
  fake.db.user.push({ id, displayName: name, email: `${id}@example.test`, handle: id, openClubId: null, vectorTeamSince: null, guestSince: null, retiredAt: null });
}

/** A Player in a Club; Claimed when it has an Account. */
function player(id: string, name: string, clubId: string, userId: string | null = null, createdAt = "2026-11-01") {
  fake.db.player.push({ id, displayName: name, userId, claimed: userId !== null, deletedAt: null, createdAt: new Date(createdAt) });
  fake.db.clubMember.push({ id: `cm-${clubId}-${id}`, clubId, playerId: id, leftAt: null });
}

/** A doubles Match, 11–7. */
function match(id: string, clubId: string, players: [string, string, string, string], date: string) {
  const [a, b, c, d] = players;
  fake.db.match.push({ id, clubId, matchDate: new Date(date), voidedAt: null, enteredByUserId: "u-alex", createdAt: new Date(date), fingerprint: null, tag: null });
  [a, b].forEach((p, i) => fake.db.matchParticipant.push({ id: `${id}-1${i}`, matchId: id, playerId: p, team: 1 }));
  [c, d].forEach((p, i) => fake.db.matchParticipant.push({ id: `${id}-2${i}`, matchId: id, playerId: p, team: 2 }));
  fake.db.game.push({ id: `${id}-g`, matchId: id, gameOrder: 1, team1Score: 11, team2Score: 7 });
}

const actInA = () => jest.mocked(signedInAdmin).mockResolvedValue({ userId: "u-alex", clubId: A, vectorTeam: false, closed: false });
const mergeBIntoA = async () => {
  jest.mocked(signedInAdmin).mockResolvedValue({ userId: "u-alex", clubId: B, vectorTeam: false, closed: false });
  const res = await merge(new NextRequest("http://localhost/api/admin/club/merge", { method: "POST", body: JSON.stringify({ clubId: A }) }));
  expect((await res.json()).outcome).toBe("merged");
  actInA();
};
const post = (body: unknown) => ({ method: "POST", body: JSON.stringify(body) });
const decideRequest = (id: string, decision: string) =>
  decide(new NextRequest(`http://localhost/api/admin/merge-requests/${id}`, post({ decision })), { params: Promise.resolve({ id }) });
const pairs = async () => (await (await listPairs()).json()).pairs as { id: string; copies: { id: string; result: string }[] }[];
const reviews = () =>
  fake.db.mergeRequest.map((r: Row) => ({ keep: r.keepPlayerId, keepUser: r.keepUserId, merge: r.mergePlayerId, clubId: r.clubId, reason: r.reason }));

beforeEach(() => {
  jest.clearAllMocks();
  Object.assign(prisma, fake.reset());
  club(A, "Harbour Paddlers");
  club(B, "Pier Smashers");
  account("u-alex", "Alex");
  // Alex is an Admin of both, so the Club merge happens at once.
  fake.db.clubRole.push({ id: "r1", clubId: A, userId: "u-alex", role: "admin", grantedByUserId: null });
  fake.db.clubRole.push({ id: "r2", clubId: B, userId: "u-alex", role: "admin", grantedByUserId: null });
  player("p-alex", "Alex", A, "u-alex");
  player("p-kit", "Kit", A);
  player("p-lee", "Lee", A);
  player("p-mo", "Mo", B);
});

describe("same-name Players after a Club merge", () => {
  it("asks A's Admins about a Claimed Player and an Unclaimed one with the same name key", async () => {
    account("u-bob", "Bob");
    player("p-bob-a", "Bob Smith", A, "u-bob");
    player("p-bob-b", "  bob   SMITH ", B);

    await mergeBIntoA();

    expect(reviews()).toEqual([
      { keep: "p-bob-a", keepUser: "u-bob", merge: "p-bob-b", clubId: A, reason: REVIEW_REASONS.clubMerge },
    ]);
  });

  it("keeps the older of two Unclaimed Players, with no Account on either side", async () => {
    player("p-sam-a", "Sam", A, null, "2026-11-05");
    player("p-sam-b", "Sam", B, null, "2026-11-02");

    await mergeBIntoA();

    expect(reviews()).toEqual([{ keep: "p-sam-b", keepUser: null, merge: "p-sam-a", clubId: A, reason: REVIEW_REASONS.clubMerge }]);
  });

  it("doesn't offer two Claimed Players, two who played in the same Match, or different names", async () => {
    account("u-jo-a", "Jo");
    account("u-jo-b", "Jo");
    player("p-jo-a", "Jo", A, "u-jo-a");
    player("p-jo-b", "Jo", B, "u-jo-b");
    player("p-ray-a", "Ray", A);
    player("p-ray-b", "Ray", B);
    match("m-rays", B, ["p-ray-a", "p-mo", "p-ray-b", "p-kit"], "2026-12-01T18:00:00Z");
    player("p-ana", "Ana", B);

    await mergeBIntoA();

    expect(reviews()).toEqual([]);
  });

  it("merges on Approve through the Merge service, and leaves both on Decline", async () => {
    player("p-sam-a", "Sam", A, null, "2026-11-05");
    player("p-sam-b", "Sam", B, null, "2026-11-02");
    player("p-ty-a", "Ty", A, null, "2026-11-05");
    player("p-ty-b", "Ty", B, null, "2026-11-02");
    await mergeBIntoA();
    const [sam, ty] = ["p-sam-a", "p-ty-a"].map((m) => fake.db.mergeRequest.find((r) => r.mergePlayerId === m)!.id);

    expect((await decideRequest(sam, "approve")).status).toBe(200);
    expect(fake.db.player.find((p) => p.id === "p-sam-a")!.deletedAt).toBeInstanceOf(Date);

    expect((await decideRequest(ty, "decline")).status).toBe(200);
    expect(fake.db.player.filter((p) => p.id.startsWith("p-ty") && !p.deletedAt)).toHaveLength(2);
  });
});

describe("Recorded twice?", () => {
  it("lists two records of one Match that the Club merge brought together", async () => {
    match("m-a", A, ["p-alex", "p-kit", "p-lee", "p-mo"], "2026-12-05T18:00:00Z");
    match("m-b", B, ["p-kit", "p-alex", "p-mo", "p-lee"], "2026-12-05T20:00:00Z"); // Players in another order
    match("m-other", B, ["p-alex", "p-kit", "p-lee", "p-mo"], "2026-12-06T18:00:00Z"); // another day

    await mergeBIntoA();

    const listed = await pairs();
    expect(listed).toHaveLength(1);
    expect(listed[0].copies.map((c) => c.id)).toEqual(["m-a", "m-b"]);
    expect(listed[0].copies[0].result).toBe("Alex & Kit beat Lee & Mo 11–7");
  });

  it("is found again after an approved merge review makes two Matches identical", async () => {
    player("p-bob-a", "Bob", A, null, "2026-11-02");
    player("p-bob-b", "Bob", B, null, "2026-11-05");
    match("m-a", A, ["p-bob-a", "p-kit", "p-lee", "p-alex"], "2026-12-05T18:00:00Z");
    match("m-b", B, ["p-bob-b", "p-kit", "p-lee", "p-alex"], "2026-12-05T19:00:00Z");
    await mergeBIntoA();
    expect(await pairs()).toEqual([]);

    const review = fake.db.mergeRequest.find((r) => r.mergePlayerId === "p-bob-b")!.id;
    expect((await decideRequest(review, "approve")).status).toBe(200);

    expect((await pairs()).map((p) => p.copies.map((c) => c.id))).toEqual([["m-a", "m-b"]]);
  });

  it("stops listing a pair once one copy is Voided, with the usual Void and recalculation", async () => {
    match("m-a", A, ["p-alex", "p-kit", "p-lee", "p-mo"], "2026-12-05T18:00:00Z");
    match("m-b", B, ["p-alex", "p-kit", "p-lee", "p-mo"], "2026-12-05T20:00:00Z");
    await mergeBIntoA();

    const res = await voidMatch(new NextRequest("http://localhost/api/admin/matches/m-b/void", post({})), { params: Promise.resolve({ id: "m-b" }) });
    expect(res.status).toBe(200);
    expect(runRecompute).toHaveBeenCalled();
    expect(await pairs()).toEqual([]);
    expect(fake.db.match.find((m) => m.id === "m-a")!.voidedAt).toBeNull();
  });

  it("remembers keeping both: the pair isn't listed again, even when the check runs again", async () => {
    match("m-a", A, ["p-alex", "p-kit", "p-lee", "p-mo"], "2026-12-05T18:00:00Z");
    match("m-b", B, ["p-alex", "p-kit", "p-lee", "p-mo"], "2026-12-05T20:00:00Z");
    await mergeBIntoA();
    const [pair] = await pairs();

    const res = await keep(new NextRequest(`http://localhost/api/admin/recorded-twice/${pair.id}`, post({ action: "keep" })), { params: Promise.resolve({ id: pair.id }) });
    expect(res.status).toBe(200);
    expect(await pairs()).toEqual([]);

    expect(await findRecordedTwice(prisma as never, A)).toBe(0);
    expect(await pairs()).toEqual([]);
    expect(fake.db.match.filter((m) => m.voidedAt)).toEqual([]);
  });

  it("doesn't keep a pair from another Club", async () => {
    match("m-a", A, ["p-alex", "p-kit", "p-lee", "p-mo"], "2026-12-05T18:00:00Z");
    match("m-b", B, ["p-alex", "p-kit", "p-lee", "p-mo"], "2026-12-05T20:00:00Z");
    await mergeBIntoA();
    const [pair] = await pairs();
    jest.mocked(signedInAdmin).mockResolvedValue({ userId: "u-alex", clubId: "club-elsewhere", vectorTeam: false, closed: false });
    const res = await keep(new NextRequest(`http://localhost/api/admin/recorded-twice/${pair.id}`, post({ action: "keep" })), { params: Promise.resolve({ id: pair.id }) });
    expect(res.status).toBe(404);
  });
});
