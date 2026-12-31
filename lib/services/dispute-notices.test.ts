/**
 * @jest-environment node
 *
 * Home's Dispute notices (#141): the Disputes its Recorder can still accept, and the settled ones
 * not seen yet. Every name is made up.
 */

jest.mock("@/lib/db", () => ({
  prisma: {
    dispute: { findMany: jest.fn() },
    user: { findUnique: jest.fn(), updateMany: jest.fn() },
    auditEvent: { findMany: jest.fn() },
  },
}));

import { prisma } from "@/lib/db";
import { getDisputeNotices, markDisputesSeen } from "./dispute-notices";

const ME = "user-me";
const NOW = new Date("2026-12-18T20:00:00Z"); // 3 pm on Dec 18 in New York

const FOUR = [
  { team: 1, playerId: "Riley" },
  { team: 1, playerId: "Jo" },
  { team: 2, playerId: "Lee" },
  { team: 2, playerId: "Kit" },
];

/** A Dispute by Lee on a Match I recorded today, Riley & Jo 11–7 Lee & Kit; Lee says 7–11. */
function row(id: string, over: object = {}, match: object = {}) {
  return {
    id,
    raisedByUserId: "user-lee",
    raisedBy: { displayName: "Lee Ortiz" },
    raisedAt: new Date("2026-12-18T19:00:00Z"),
    status: "open",
    settledAt: null,
    settledByUserId: null,
    team1Score: 7,
    team2Score: 11,
    note: null,
    players: FOUR.map((s) => ({ ...s, newName: null, player: { displayName: s.playerId } })),
    correction: null,
    match: {
      id: `match-${id}`,
      enteredByUserId: ME,
      createdAt: new Date("2026-12-18T18:00:00Z"),
      voidedAt: null,
      participants: FOUR,
      games: [{ team1Score: 11, team2Score: 7 }],
      ...match,
    },
    ...over,
  };
}

let account: { disputesSeenAt: Date | null };
/** Matches their Recorder took back with Undo (#149): an undo_match in the audit log. */
let undone: string[];
beforeEach(() => {
  account = { disputesSeenAt: null };
  undone = [];
  jest.mocked(prisma.auditEvent.findMany).mockImplementation((async ({ where }: { where: { actionType: string; entityId: { in: string[] } } }) =>
    where.actionType === "undo_match" ? undone.filter((id) => where.entityId.in.includes(id)).map((entityId) => ({ entityId })) : []) as never);
  jest.mocked(prisma.user.findUnique).mockImplementation((async () => account) as never);
});

const read = async (...rows: object[]) => {
  jest.mocked(prisma.dispute.findMany).mockResolvedValue(rows as never);
  return getDisputeNotices(ME, NOW);
};

describe("a Dispute to accept", () => {
  it("says who disputes the score, the score they say is right, and offers Accept with it", async () => {
    const { toAccept } = await read(row("d1"));
    expect(toAccept).toEqual([
      {
        disputeId: "d1",
        matchId: "match-d1",
        title: "Lee Ortiz disputes a score",
        words: "They say Riley & Jo 7–11 Lee & Kit, not 11–7. Accept by midnight, or an Admin settles it.",
        accept: "Accept 7–11",
      },
    ]);
  });

  it("is there only while its Recorder can accept it: until midnight on the day they recorded it", async () => {
    const yesterday = { createdAt: new Date("2026-12-18T04:59:00Z") }; // just before club midnight
    const { toAccept } = await read(row("today"), row("yesterday", {}, yesterday));
    expect(toAccept.map((d) => d.disputeId)).toEqual(["today"]);
  });
});

describe("a settled Dispute", () => {
  const settled = (id: string, status: string, over: object = {}, match: object = {}) =>
    row(id, { status, settledAt: new Date("2026-12-18T16:00:00Z"), settledByUserId: "user-admin", ...over }, match);
  const corrected = {
    participants: [
      { team: 1, player: { id: "Riley", displayName: "Riley" } },
      { team: 1, player: { id: "Jo", displayName: "Jo" } },
      { team: 2, player: { id: "Lee", displayName: "Lee" } },
      { team: 2, player: { id: "Kit", displayName: "Kit" } },
    ],
    games: [{ team1Score: 7, team2Score: 11 }],
  };

  it("says whose Dispute it was and how it ended", async () => {
    const { settled: notices } = await read(
      settled("adjusted", "adjusted", { correction: corrected }),
      settled("voided", "adjusted", {}, { voidedAt: new Date("2026-12-18T16:00:00Z") }),
      settled("rejected", "rejected"),
      settled("already-right", "accepted"),
      settled("expired", "expired", { settledByUserId: null }),
    );
    expect(notices).toEqual([
      { disputeId: "adjusted", title: "Lee Ortiz's Dispute is settled", words: "The Match is now Kit & Lee beat Jo & Riley 11–7." },
      { disputeId: "voided", title: "Lee Ortiz's Dispute is settled", words: "An Admin made the Match Void." },
      { disputeId: "rejected", title: "Lee Ortiz's Dispute is settled", words: "The Match stays as recorded." },
      { disputeId: "already-right", title: "Lee Ortiz's Dispute is settled", words: "The Match stays as recorded." },
      {
        disputeId: "expired",
        title: "Lee Ortiz's Dispute is settled",
        words: "Nobody settled it in time, so the Match stays as recorded.",
      },
    ]);
  });

  it("says the Recorder took the Match back when they undid it (#149)", async () => {
    undone = ["match-d1"];
    const undoneRow = settled(
      "d1",
      "adjusted",
      { raisedByUserId: ME, settledByUserId: "user-gray" },
      { enteredByUserId: "user-gray", enteredBy: { player: { displayName: "Gray Hollis" } }, voidedAt: new Date("2026-12-18T16:00:00Z") },
    );
    expect((await read(undoneRow)).settled).toEqual([
      { disputeId: "d1", title: "Your Dispute is settled", words: "Gray Hollis took the Match back, so it no longer counts." },
    ]);
  });

  it("says an Admin made it Void when its Recorder, an Admin too, voided it as Admin", async () => {
    const voidedAsAdmin = settled(
      "d1",
      "adjusted",
      { raisedByUserId: ME, settledByUserId: "user-gray" },
      { enteredByUserId: "user-gray", enteredBy: { player: { displayName: "Gray Hollis" } }, voidedAt: new Date("2026-12-18T16:00:00Z") },
    );
    expect((await read(voidedAsAdmin)).settled).toMatchObject([{ words: "An Admin made the Match Void." }]);
  });

  it("says \"Your Dispute\" to the Player who disputed", async () => {
    const mine = settled("d1", "rejected", { raisedByUserId: ME }, { enteredByUserId: "user-gray" });
    expect((await read(mine)).settled).toMatchObject([{ title: "Your Dispute is settled" }]);
  });

  it("isn't shown to whoever settled it", async () => {
    const accepted = settled("d1", "accepted", { settledByUserId: ME, correction: corrected });
    expect((await read(accepted)).settled).toEqual([]);
  });

  it("shows once: not when it was settled before Home's notices were last seen", async () => {
    account.disputesSeenAt = new Date("2026-12-18T17:00:00Z");
    const before = settled("before", "rejected");
    const after = settled("after", "rejected", { settledAt: new Date("2026-12-18T18:00:00Z") });
    expect((await read(before, after)).settled.map((d) => d.disputeId)).toEqual(["after"]);
  });

  it("isn't a Dispute to accept", async () => {
    expect((await read(settled("d1", "rejected"))).toAccept).toEqual([]);
  });
});

it("marks them seen, never moving the time back, say from an older tab", async () => {
  const at = new Date("2026-12-18T21:00:00Z");
  await markDisputesSeen(ME, at);
  expect(prisma.user.updateMany).toHaveBeenCalledWith({
    where: { id: ME, OR: [{ disputesSeenAt: null }, { disputesSeenAt: { lt: at } }] },
    data: { disputesSeenAt: at },
  });
});
