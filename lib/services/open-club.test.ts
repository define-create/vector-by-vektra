/**
 * The open Club (#78): which Clubs an Account can open, which one is open, and
 * switching. The database is the in-memory fake. Every name is made up.
 */

import { fakePrisma } from "@/lib/testing/fake-prisma";
import { FOUNDERS_CLUB_ID, NO_CLUB } from "@/lib/clubs";
import { actsAsAdminOf, clubsOf, openClub, openClubOf, seesClub } from "./open-club";

const fake = fakePrisma();
let db: ReturnType<typeof fake.reset>;

beforeEach(() => {
  db = fake.reset();
  fake.db.club.push(
    { id: FOUNDERS_CLUB_ID, name: "Founders Club", timeZone: "America/New_York", createdAt: new Date("2026-01-01") },
    { id: "club-riverside", name: "Riverside", timeZone: "America/Chicago", createdAt: new Date("2026-06-01") },
    { id: "club-harbour", name: "Harbour Lane", timeZone: "Europe/London", createdAt: new Date("2026-07-01") },
  );
  fake.db.user.push(
    { id: "u-avery", openClubId: null, vectorTeamSince: null },
    { id: "u-blake", openClubId: null, vectorTeamSince: null },
    { id: "u-team", openClubId: null, vectorTeamSince: new Date("2026-01-01") },
    { id: "u-casey", openClubId: null, vectorTeamSince: null },
  );
  fake.db.player.push(
    { id: "p-avery", userId: "u-avery", deletedAt: null },
    { id: "p-blake", userId: "u-blake", deletedAt: null },
  );
  fake.db.clubMember.push(
    { id: "m1", clubId: FOUNDERS_CLUB_ID, playerId: "p-avery", leftAt: null },
    { id: "m2", clubId: FOUNDERS_CLUB_ID, playerId: "p-blake", leftAt: null },
    { id: "m3", clubId: "club-riverside", playerId: "p-blake", leftAt: null },
    { id: "m4", clubId: "club-harbour", playerId: "p-blake", leftAt: new Date("2026-08-01") },
  );
  // Casey runs Harbour Lane without playing there.
  fake.db.clubRole.push({ id: "r1", clubId: "club-harbour", userId: "u-casey", role: "admin" });
});

const ids = (clubs: { id: string }[]) => clubs.map((c) => c.id);

describe("the Clubs an Account can open", () => {
  it("are the Clubs its Player is a Member of, oldest first, without the ones it left", async () => {
    expect(ids(await clubsOf(db as never, "u-blake"))).toEqual([FOUNDERS_CLUB_ID, "club-riverside"]);
  });

  it("include a Club where the Account holds a role without playing", async () => {
    expect(ids(await clubsOf(db as never, "u-casey"))).toEqual(["club-harbour"]);
  });

  it("are only the Founders Club for someone who's only in it", async () => {
    expect(await clubsOf(db as never, "u-avery")).toEqual([{ id: FOUNDERS_CLUB_ID, name: "Founders Club" }]);
  });

  it("are every Club for the Vector Team", async () => {
    expect(ids(await clubsOf(db as never, "u-team"))).toEqual([FOUNDERS_CLUB_ID, "club-riverside", "club-harbour"]);
  });
});

describe("the open Club", () => {
  it("is the Founders Club when none was chosen", async () => {
    expect(await openClubOf(db as never, "u-blake")).toEqual({
      id: FOUNDERS_CLUB_ID,
      name: "Founders Club",
      timeZone: "America/New_York",
      closed: false,
    });
  });

  it("is no Club for an Account in none, never the Founders Club (#83)", async () => {
    fake.db.user.push({ id: "u-new", openClubId: null, vectorTeamSince: null });
    expect(await openClubOf(db as never, "u-new")).toEqual({ id: NO_CLUB, name: "", timeZone: "America/New_York", closed: false });
    expect(await clubsOf(db as never, "u-new")).toEqual([]);
  });

  it("is the Club chosen, with its own time zone", async () => {
    expect(await openClub(db as never, "u-blake", "club-riverside")).toBe("opened");
    expect(await openClubOf(db as never, "u-blake")).toEqual({
      id: "club-riverside",
      name: "Riverside",
      timeZone: "America/Chicago",
      closed: false,
    });
  });

  it("can't be a Club the Account isn't in, or one it left", async () => {
    expect(await openClub(db as never, "u-avery", "club-riverside")).toBe("not_yours");
    expect(await openClub(db as never, "u-blake", "club-harbour")).toBe("not_yours");
    expect((await openClubOf(db as never, "u-avery")).id).toBe(FOUNDERS_CLUB_ID);
  });

  it("goes back to one of the Account's Clubs once it has left the one that was open", async () => {
    await openClub(db as never, "u-blake", "club-riverside");
    fake.db.clubMember.find((m) => m.id === "m3")!.leftAt = new Date();
    expect((await openClubOf(db as never, "u-blake")).id).toBe(FOUNDERS_CLUB_ID);
  });

  it("can be any Club for the Vector Team", async () => {
    expect(await openClub(db as never, "u-team", "club-harbour")).toBe("opened");
    expect((await openClubOf(db as never, "u-team")).id).toBe("club-harbour");
  });

  it("says when it's closed (#85)", async () => {
    fake.db.club.find((c) => c.id === FOUNDERS_CLUB_ID)!.closedAt = new Date("2026-12-01");
    expect((await openClubOf(db as never, "u-blake")).closed).toBe(true);
  });

  it("is never a deleted Club, for the Vector Team either (#85)", async () => {
    fake.db.club.find((c) => c.id === "club-riverside")!.deletedAt = new Date("2026-12-01");
    expect(ids(await clubsOf(db as never, "u-blake"))).toEqual([FOUNDERS_CLUB_ID]);
    expect(ids(await clubsOf(db as never, "u-team"))).toEqual([FOUNDERS_CLUB_ID, "club-harbour"]);
    expect(await openClub(db as never, "u-team", "club-riverside")).toBe("not_yours");
    expect(await openClub(db as never, "u-team", "club-nowhere")).toBe("not_yours");
    expect(await seesClub(db as never, "u-team", "club-riverside")).toBe(false);
    expect(await seesClub(db as never, "u-team", "club-harbour")).toBe(true);
  });

  it("is never a Club merged into another, for the Vector Team either (#86)", async () => {
    fake.db.club.find((c) => c.id === "club-riverside")!.mergedIntoId = "club-harbour";
    expect(ids(await clubsOf(db as never, "u-team"))).toEqual([FOUNDERS_CLUB_ID, "club-harbour"]);
    expect(await openClub(db as never, "u-team", "club-riverside")).toBe("not_yours");
    expect(await seesClub(db as never, "u-team", "club-riverside")).toBe(false);
  });
});

describe("acting as an Admin", () => {
  it("is for the Club's Admins, and the Vector Team in any Club", async () => {
    expect(await actsAsAdminOf(db as never, "u-casey", "club-harbour")).toBe(true);
    expect(await actsAsAdminOf(db as never, "u-casey", FOUNDERS_CLUB_ID)).toBe(false);
    expect(await actsAsAdminOf(db as never, "u-team", "club-riverside")).toBe(true);
    expect(await actsAsAdminOf(db as never, "u-blake", "club-riverside")).toBe(false);
  });
});
