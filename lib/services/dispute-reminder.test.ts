/**
 * @jest-environment node
 *
 * Disputes nobody settles (#52): 3 daily reminders, then expiry. Every name is made up.
 */

jest.mock("@/lib/db", () => ({
  prisma: {
    dispute: { findMany: jest.fn(), updateMany: jest.fn() },
    user: { findMany: jest.fn() },
    $transaction: jest.fn(),
  },
}));
jest.mock("@/lib/email", () => ({ sendDisputeReminder: jest.fn() }));
jest.mock("@/lib/services/settle-dispute", () => ({ markSettled: jest.fn() }));

import { prisma } from "@/lib/db";
import { clubRoleTable } from "@/lib/testing/club-role-table";
import { sendDisputeReminder } from "@/lib/email";
import { markSettled } from "@/lib/services/settle-dispute";
import { expireUnsettledDisputes, remindAdminsOfOpenDisputes, runDisputeReminders } from "./dispute-reminder";

const NOW = new Date("2026-12-21T03:00:00Z"); // 10 pm on Dec 20 in New York
const seats = (names: string[]) =>
  names.map((displayName, i) => ({ team: i < 2 ? 1 : 2, newName: null, player: { id: displayName, displayName, deletedAt: null } }));

function row(id: string, raisedAt: string, remindersSent = 0, tag: string | null = "Tuesday Ladder", club = { id: "founders-club", name: "Founders Club" }) {
  return {
    id,
    raisedAt: new Date(raisedAt),
    raisedBy: { displayName: "Casey" },
    team1Score: 9,
    team2Score: 11,
    note: null,
    remindersSent,
    players: seats(["Avery", "Blake", "Casey", "Drew"]),
    match: {
      clubId: club.id,
      club: { name: club.name },
      tag,
      createdAt: new Date("2026-12-17T18:00:00Z"),
      enteredBy: { displayName: "Gray" },
      participants: seats(["Avery", "Blake", "Casey", "Drew"]),
      games: [{ team1Score: 11, team2Score: 9 }],
    },
  };
}

const findMany = jest.mocked(prisma.dispute.findMany);
const remind = async (...rows: object[]) => {
  findMany.mockResolvedValue(rows as never);
  return remindAdminsOfOpenDisputes(NOW);
};
const sentDisputes = () => jest.mocked(sendDisputeReminder).mock.calls[0]![0].disputes;

beforeEach(() => {
  jest.clearAllMocks();
  // The Club's Admins (#77).
  Object.assign(prisma, {
    clubRole: clubRoleTable([
      { userId: "admin1", role: "admin" },
      { userId: "admin2", role: "admin" },
    ]),
  });
  jest.mocked(prisma.$transaction).mockImplementation(((fn: (tx: object) => unknown) => fn({})) as never);
});

describe("reminders", () => {
  it("asks for open Disputes over 24 hours old, with fewer than 3 reminders and none in the last 12 hours", async () => {
    await remind();
    expect(findMany.mock.calls[0]![0]!.where).toEqual({
      status: "open",
      match: { voidedAt: null },
      raisedAt: { lt: new Date("2026-12-20T03:00:00Z") },
      remindersSent: { lt: 3 },
      OR: [{ lastRemindedAt: null }, { lastRemindedAt: { lt: new Date("2026-12-20T15:00:00Z") } }],
    });
  });

  it("sends nothing when no Dispute is due", async () => {
    expect(await remind()).toBe(0);
    expect(sendDisputeReminder).not.toHaveBeenCalled();
    expect(prisma.dispute.updateMany).not.toHaveBeenCalled();
  });

  it("lists every due Dispute in one email to the Admins, the third reminder marked final", async () => {
    const count = await remind(
      row("d1", "2026-12-17T20:00:00Z", 2), // 3 days and 7 hours ago, 2 reminders so far
      row("d2", "2026-12-20T02:00:00Z", 0, null), // 25 hours ago
    );
    expect(count).toBe(2);
    expect(sendDisputeReminder).toHaveBeenCalledTimes(1);
    expect(jest.mocked(sendDisputeReminder).mock.calls[0]![0].adminEmails).toEqual(["admin1@example.test", "admin2@example.test"]);
    expect(jest.mocked(sendDisputeReminder).mock.calls[0]![0].club).toBe("Founders Club");
    expect(sentDisputes()).toEqual([
      {
        event: "Tuesday Ladder",
        recordedBy: "Gray",
        recordedResult: "Avery & Blake beat Casey & Drew 11–9",
        raisedBy: "Casey",
        raisedOn: "Dec 17",
        daysOpen: 3,
        proposedResult: "Casey & Drew beat Avery & Blake 11–9",
        final: true,
      },
      expect.objectContaining({ event: null, raisedOn: "Dec 19", daysOpen: 1, final: false }),
    ]);
  });

  it("sends each Club's Disputes to that Club's Admins, in one email per Club (#82)", async () => {
    Object.assign(prisma, {
      clubRole: clubRoleTable([
        { userId: "admin1", role: "admin" },
        { userId: "harbour-admin", role: "admin", clubId: "club-harbour" },
      ]),
    });
    const harbour = { id: "club-harbour", name: "Harbour" };
    expect(await remind(row("d1", "2026-12-17T20:00:00Z"), row("d2", "2026-12-19T20:00:00Z", 0, "Harbour Cup", harbour))).toBe(2);

    const sent = jest.mocked(sendDisputeReminder).mock.calls.map(([email]) => ({
      club: email.club,
      to: email.adminEmails,
      events: email.disputes.map((d) => d.event),
    }));
    expect(sent).toEqual([
      { club: "Founders Club", to: ["admin1@example.test"], events: ["Tuesday Ladder"] },
      { club: "Harbour", to: ["harbour-admin@example.test"], events: ["Harbour Cup"] },
    ]);
    expect(jest.mocked(prisma.dispute.updateMany).mock.calls.map(([args]) => args.where)).toEqual([
      { id: { in: ["d1"] } },
      { id: { in: ["d2"] } },
    ]);
  });

  it("counts each reminder once it's sent", async () => {
    await remind(row("d1", "2026-12-17T20:00:00Z", 1), row("d2", "2026-12-20T02:00:00Z"));
    expect(prisma.dispute.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ["d1", "d2"] } },
      data: { remindersSent: { increment: 1 }, lastRemindedAt: NOW },
    });
  });

  it("counts nothing when the email can't be sent, so it's tried again tomorrow", async () => {
    jest.mocked(sendDisputeReminder).mockRejectedValueOnce(new Error("RESEND_API_KEY is not configured."));
    await expect(remind(row("d1", "2026-12-17T20:00:00Z"))).rejects.toThrow();
    expect(prisma.dispute.updateMany).not.toHaveBeenCalled();
  });
});

describe("expiry", () => {
  it("expires the open ones whose final reminder went out before tonight, as settled by nobody", async () => {
    findMany.mockResolvedValue([{ id: "d1", matchId: "m1", match: { clubId: "founders-club" } }, { id: "d2", matchId: "m2", match: { clubId: "club-harbour" } }] as never);
    jest.mocked(markSettled).mockResolvedValueOnce(true).mockResolvedValueOnce(false); // d2 was settled meanwhile
    expect(await expireUnsettledDisputes(NOW)).toBe(1);
    expect(findMany.mock.calls[0]![0]!.where).toEqual({
      status: "open",
      remindersSent: { gte: 3 },
      lastRemindedAt: { lt: new Date("2026-12-20T15:00:00Z") },
    });
    expect(markSettled).toHaveBeenCalledWith({}, { id: "d1", matchId: "m1", clubId: "founders-club" }, null, "expired", null);
    expect(markSettled).toHaveBeenCalledWith({}, { id: "d2", matchId: "m2", clubId: "club-harbour" }, null, "expired", null);
  });

  it("expires before reminding, and reports both", async () => {
    findMany.mockResolvedValueOnce([{ id: "d1", matchId: "m1", match: { clubId: "founders-club" } }] as never).mockResolvedValueOnce([row("d2", "2026-12-19T20:00:00Z")] as never);
    jest.mocked(markSettled).mockResolvedValue(true);
    expect(await runDisputeReminders(NOW)).toEqual({ expired: 1, reminded: 1 });
    expect(jest.mocked(markSettled).mock.invocationCallOrder[0]).toBeLessThan(
      jest.mocked(sendDisputeReminder).mock.invocationCallOrder[0]!,
    );
  });
});
