/**
 * @jest-environment node
 *
 * The waitlist's one email (#92), sent by the nightly job. A small in-memory
 * waitlist stands in for the database; the addresses are made up.
 */

interface Entry {
  id: string;
  email: string;
  createdAt: Date;
  emailedAt: Date | null;
}

let table: Entry[] = [];

jest.mock("@/lib/db", () => ({
  prisma: {
    waitlistEntry: {
      findMany: jest.fn(async ({ where }: { where: { emailedAt: null } }) =>
        table.filter((e) => (where.emailedAt === null ? e.emailedAt === null : true)).map((e) => ({ ...e })),
      ),
      updateMany: jest.fn(async ({ where, data }: { where: { id: string; emailedAt: null }; data: { emailedAt: Date } }) => {
        const hit = table.filter((e) => e.id === where.id && e.emailedAt === null);
        for (const e of hit) e.emailedAt = data.emailedAt;
        return { count: hit.length };
      }),
    },
  },
}));
jest.mock("@/lib/email", () => ({ sendWaitlistOpenEmail: jest.fn() }));

import { sendWaitlistOpenEmail } from "@/lib/email";
import { emailWaitlist } from "./waitlist-email";

const NOW = new Date("2026-12-26T03:00:00Z");
const entry = (id: string, email: string, emailedAt: Date | null = null): Entry => ({
  id,
  email,
  createdAt: new Date("2026-11-01T12:00:00Z"),
  emailedAt,
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(sendWaitlistOpenEmail).mockResolvedValue(true);
  table = [
    entry("w1", "avery@example.com"),
    entry("w2", "blake@example.com"),
    entry("w3", "casey@example.com", new Date("2026-12-20T03:00:00Z")),
  ];
});

it("emails everyone not yet emailed, and dates each entry", async () => {
  expect(await emailWaitlist(NOW)).toEqual({ sent: 2, failed: 0 });
  expect(jest.mocked(sendWaitlistOpenEmail).mock.calls.map((c) => c[0]).sort()).toEqual([
    "avery@example.com",
    "blake@example.com",
  ]);
  expect(table.map((e) => e.emailedAt?.toISOString())).toEqual([
    NOW.toISOString(),
    NOW.toISOString(),
    "2026-12-20T03:00:00.000Z",
  ]);
});

it("sends nothing new when it runs a second time", async () => {
  await emailWaitlist(NOW);
  jest.mocked(sendWaitlistOpenEmail).mockClear();
  expect(await emailWaitlist(new Date("2026-12-27T03:00:00Z"))).toEqual({ sent: 0, failed: 0 });
  expect(sendWaitlistOpenEmail).not.toHaveBeenCalled();
  expect(table[0]!.emailedAt).toEqual(NOW);
});

it("leaves a failed send unmarked for tomorrow, and still emails the others", async () => {
  const error = jest.spyOn(console, "error").mockImplementation(() => {});
  jest.mocked(sendWaitlistOpenEmail).mockImplementation(async (to) => {
    if (to === "avery@example.com") throw new Error("Resend is down");
    return true;
  });

  expect(await emailWaitlist(NOW)).toEqual({ sent: 1, failed: 1 });
  expect(table.find((e) => e.id === "w1")!.emailedAt).toBeNull();
  expect(table.find((e) => e.id === "w2")!.emailedAt).toEqual(NOW);
  expect(error).toHaveBeenCalled();
  expect(JSON.stringify(error.mock.calls)).not.toContain("avery@example.com");

  // The next night tries it again.
  jest.mocked(sendWaitlistOpenEmail).mockResolvedValue(true);
  expect(await emailWaitlist(new Date("2026-12-27T03:00:00Z"))).toEqual({ sent: 1, failed: 0 });
  expect(table.every((e) => e.emailedAt)).toBe(true);
  error.mockRestore();
});

it("leaves an entry unmarked when the email wasn't sent", async () => {
  jest.mocked(sendWaitlistOpenEmail).mockResolvedValue(false);
  expect(await emailWaitlist(NOW)).toEqual({ sent: 0, failed: 2 });
  expect(table.filter((e) => e.emailedAt === null).map((e) => e.id)).toEqual(["w1", "w2"]);
});
