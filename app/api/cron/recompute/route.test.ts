/**
 * @jest-environment node
 *
 * The nightly job: who may start it, and the Dispute reminder in it (#52).
 */

jest.mock("next/cache", () => ({ revalidateTag: jest.fn(), revalidatePath: jest.fn() }));
jest.mock("@/lib/services/recompute", () => ({ runRecompute: jest.fn() }));
jest.mock("@/lib/services/dispute-reminder", () => ({ remindAdminsOfOpenDisputes: jest.fn() }));

import { runRecompute } from "@/lib/services/recompute";
import { remindAdminsOfOpenDisputes } from "@/lib/services/dispute-reminder";
import { GET } from "./route";

const call = (authorization?: string) =>
  GET(new Request("https://vector.example.com/api/cron/recompute", { headers: authorization ? { authorization } : {} }));

const saved = process.env.CRON_SECRET;
beforeEach(() => {
  jest.clearAllMocks();
  process.env.CRON_SECRET = "s3cret";
  jest.mocked(remindAdminsOfOpenDisputes).mockResolvedValue(2);
});
afterAll(() => {
  process.env.CRON_SECRET = saved;
});

it("runs only with the secret", async () => {
  for (const header of [undefined, "Bearer wrong", "s3cret"]) {
    expect((await call(header)).status).toBe(401);
  }
  expect(remindAdminsOfOpenDisputes).not.toHaveBeenCalled();
  expect(runRecompute).not.toHaveBeenCalled();
});

it("can't be started by anyone when no secret is set", async () => {
  delete process.env.CRON_SECRET;
  expect((await call("Bearer undefined")).status).toBe(401);
  expect((await call("Bearer ")).status).toBe(401);
  expect(runRecompute).not.toHaveBeenCalled();
});

it("reminds the Admins, then recalculates", async () => {
  const res = await call("Bearer s3cret");
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ ok: true, disputesReminded: 2 });
  expect(remindAdminsOfOpenDisputes).toHaveBeenCalledTimes(1);
  expect(jest.mocked(remindAdminsOfOpenDisputes).mock.invocationCallOrder[0]).toBeLessThan(
    jest.mocked(runRecompute).mock.invocationCallOrder[0]!,
  );
  expect(runRecompute).toHaveBeenCalledWith("nightly");
});

it("still recalculates when the reminder fails", async () => {
  const error = jest.spyOn(console, "error").mockImplementation(() => {});
  jest.mocked(remindAdminsOfOpenDisputes).mockRejectedValue(new Error("db down"));
  const res = await call("Bearer s3cret");
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ ok: true, disputesReminded: null });
  expect(runRecompute).toHaveBeenCalledTimes(1);
  error.mockRestore();
});
