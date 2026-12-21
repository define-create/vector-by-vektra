/**
 * @jest-environment node
 *
 * The daily reminder of Disputes left open (#52). Every name is made up.
 */

jest.mock("@/lib/db", () => ({ prisma: { dispute: { findMany: jest.fn() }, user: { findMany: jest.fn() } } }));
jest.mock("@/lib/email", () => ({ sendDisputeReminder: jest.fn() }));

import { prisma } from "@/lib/db";
import { sendDisputeReminder } from "@/lib/email";
import { remindAdminsOfOpenDisputes } from "./dispute-reminder";

const NOW = new Date("2026-12-21T03:00:00Z"); // 10 pm on Dec 20 in New York
const seats = (names: string[]) =>
  names.map((displayName, i) => ({ team: i < 2 ? 1 : 2, newName: null, player: { id: displayName, displayName, deletedAt: null } }));

function row(id: string, raisedAt: string, tag: string | null = "Tuesday Ladder") {
  return {
    id,
    raisedAt: new Date(raisedAt),
    raisedBy: { displayName: "Casey" },
    team1Score: 9,
    team2Score: 11,
    note: null,
    players: seats(["Avery", "Blake", "Casey", "Drew"]),
    match: {
      tag,
      createdAt: new Date("2026-12-17T18:00:00Z"),
      enteredBy: { displayName: "Gray" },
      participants: seats(["Avery", "Blake", "Casey", "Drew"]),
      games: [{ team1Score: 11, team2Score: 9 }],
    },
  };
}

const remind = async (...rows: object[]) => {
  jest.mocked(prisma.dispute.findMany).mockResolvedValue(rows as never);
  jest.mocked(prisma.user.findMany).mockResolvedValue([{ email: "admin1@example.com" }, { email: "admin2@example.com" }] as never);
  return remindAdminsOfOpenDisputes(NOW);
};

beforeEach(() => jest.clearAllMocks());

it("asks only for open Disputes raised more than 24 hours ago, on Matches that count", async () => {
  await remind();
  expect(jest.mocked(prisma.dispute.findMany).mock.calls[0]![0]!.where).toEqual({
    status: "open",
    match: { voidedAt: null },
    raisedAt: { lt: new Date("2026-12-20T03:00:00Z") },
  });
});

it("sends nothing when no Dispute has waited that long", async () => {
  expect(await remind()).toBe(0);
  expect(sendDisputeReminder).not.toHaveBeenCalled();
  expect(prisma.user.findMany).not.toHaveBeenCalled();
});

it("lists every waiting Dispute in one email to the Admins", async () => {
  const count = await remind(
    row("d1", "2026-12-17T20:00:00Z"), // 3 days and 7 hours ago
    row("d2", "2026-12-20T02:00:00Z", null), // 25 hours ago
  );
  expect(count).toBe(2);
  expect(sendDisputeReminder).toHaveBeenCalledTimes(1);
  expect(jest.mocked(sendDisputeReminder).mock.calls[0]![0]).toEqual({
    adminEmails: ["admin1@example.com", "admin2@example.com"],
    disputes: [
      {
        event: "Tuesday Ladder",
        recordedBy: "Gray",
        recordedResult: "Avery & Blake beat Casey & Drew 11–9",
        raisedBy: "Casey",
        raisedOn: "Dec 17",
        daysOpen: 3,
        proposedResult: "Casey & Drew beat Avery & Blake 11–9",
      },
      expect.objectContaining({ event: null, raisedOn: "Dec 19", daysOpen: 1 }),
    ],
  });
  expect(prisma.user.findMany).toHaveBeenCalledWith({ where: { role: "admin" }, select: { email: true } });
});
