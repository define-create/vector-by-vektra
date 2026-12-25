/**
 * @jest-environment node
 *
 * The nightly job: who may start it, the Dispute reminder in it (#52) and the
 * waitlist's one email (#92).
 */

jest.mock("next/cache", () => ({ revalidateTag: jest.fn(), revalidatePath: jest.fn() }));
jest.mock("@/lib/services/recompute", () => ({ runRecompute: jest.fn() }));
jest.mock("@/lib/services/dispute-reminder", () => ({ runDisputeReminders: jest.fn() }));
jest.mock("@/lib/services/waitlist-email", () => ({ emailWaitlist: jest.fn() }));

import { runRecompute } from "@/lib/services/recompute";
import { runDisputeReminders } from "@/lib/services/dispute-reminder";
import { emailWaitlist } from "@/lib/services/waitlist-email";
import { GET } from "./route";

const call = (authorization?: string) =>
  GET(new Request("https://vector.example.com/api/cron/recompute", { headers: authorization ? { authorization } : {} }));

const saved = process.env.CRON_SECRET;
beforeEach(() => {
  jest.clearAllMocks();
  process.env.CRON_SECRET = "s3cret";
  jest.mocked(runDisputeReminders).mockResolvedValue({ expired: 1, reminded: 2 });
  jest.mocked(emailWaitlist).mockResolvedValue({ sent: 3, failed: 0 });
});
afterAll(() => {
  process.env.CRON_SECRET = saved;
});

it("runs only with the secret", async () => {
  for (const header of [undefined, "Bearer wrong", "s3cret"]) {
    expect((await call(header)).status).toBe(401);
  }
  expect(runDisputeReminders).not.toHaveBeenCalled();
  expect(emailWaitlist).not.toHaveBeenCalled();
  expect(runRecompute).not.toHaveBeenCalled();
});

it("can't be started by anyone when no secret is set", async () => {
  delete process.env.CRON_SECRET;
  expect((await call("Bearer undefined")).status).toBe(401);
  expect((await call("Bearer ")).status).toBe(401);
  expect(runRecompute).not.toHaveBeenCalled();
});

it("expires and reminds Disputes, then recalculates", async () => {
  const res = await call("Bearer s3cret");
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ ok: true, disputes: { expired: 1, reminded: 2 } });
  expect(runDisputeReminders).toHaveBeenCalledTimes(1);
  expect(jest.mocked(runDisputeReminders).mock.invocationCallOrder[0]).toBeLessThan(
    jest.mocked(runRecompute).mock.invocationCallOrder[0]!,
  );
  expect(runRecompute).toHaveBeenCalledWith("nightly");
});

it("still recalculates when the reminder fails", async () => {
  const error = jest.spyOn(console, "error").mockImplementation(() => {});
  jest.mocked(runDisputeReminders).mockRejectedValue(new Error("db down"));
  const res = await call("Bearer s3cret");
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ ok: true, disputes: null });
  expect(runRecompute).toHaveBeenCalledTimes(1);
  error.mockRestore();
});

it("emails the waitlist before recalculating", async () => {
  const res = await call("Bearer s3cret");
  expect(await res.json()).toMatchObject({ ok: true, waitlist: { sent: 3, failed: 0 } });
  expect(emailWaitlist).toHaveBeenCalledTimes(1);
  expect(jest.mocked(emailWaitlist).mock.invocationCallOrder[0]).toBeLessThan(
    jest.mocked(runRecompute).mock.invocationCallOrder[0]!,
  );
});

it("still reminds and recalculates when the waitlist email fails", async () => {
  const error = jest.spyOn(console, "error").mockImplementation(() => {});
  jest.mocked(emailWaitlist).mockRejectedValue(new Error("db down"));
  const res = await call("Bearer s3cret");
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ ok: true, disputes: { expired: 1, reminded: 2 }, waitlist: null });
  expect(runRecompute).toHaveBeenCalledTimes(1);
  error.mockRestore();
});
