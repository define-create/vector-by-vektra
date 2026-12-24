/**
 * A Guest asking for a code to add an email (#63). Only a Guest can, the code
 * is one for adding an email (never for signing in), and one address can't
 * be flooded with codes. Every name and email is made up.
 */

import { NextRequest, after } from "next/server";

jest.mock("next/server", () => ({ ...jest.requireActual("next/server"), after: jest.fn() }));
jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));

jest.mock("@/lib/db", () => ({
  prisma: {
    user: { findUnique: jest.fn() },
    emailCode: { create: jest.fn(), updateMany: jest.fn() },
  },
}));

jest.mock("@/lib/email", () => ({ sendAddEmailCodeEmail: jest.fn() }));
jest.mock("@/lib/rate-limit", () => ({ emailCodeAddressLimiter: { limit: jest.fn() } }));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { sendAddEmailCodeEmail } from "@/lib/email";
import { emailCodeAddressLimiter } from "@/lib/rate-limit";
import { POST } from "./route";

const sendCode = sendAddEmailCodeEmail as jest.Mock;
const addressLimit = emailCodeAddressLimiter.limit as jest.Mock;
const findUser = prisma.user.findUnique as jest.Mock;

let afterTasks: (() => unknown)[];

const GUEST = { id: "u-guest", guestSince: new Date("2026-12-20"), retiredAt: null };

async function ask(body: unknown) {
  const res = await POST(
    new NextRequest("http://localhost/api/account/email/code", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
  for (const task of afterTasks.splice(0)) await task();
  return res;
}

beforeEach(() => {
  jest.clearAllMocks();
  afterTasks = [];
  jest.mocked(after).mockImplementation((task) => {
    afterTasks.push(task as () => unknown);
  });
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: "u-guest", guest: true } } as never);
  findUser.mockResolvedValue(GUEST);
  (prisma.emailCode.create as jest.Mock).mockResolvedValue({});
  (prisma.emailCode.updateMany as jest.Mock).mockResolvedValue({ count: 0 });
  addressLimit.mockResolvedValue({ success: true });
  sendCode.mockResolvedValue(undefined);
});

it("emails a Guest a 6-digit code for adding that email", async () => {
  const res = await ask({ email: " Riley@Example.com " });

  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ message: "Check your email." });
  expect(prisma.emailCode.create).toHaveBeenCalledWith({
    data: expect.objectContaining({ email: "riley@example.com", purpose: "add_email" }),
  });
  expect(sendCode).toHaveBeenCalledWith("riley@example.com", expect.stringMatching(/^\d{6}$/));
});

it("refuses someone signed out", async () => {
  jest.mocked(getServerSession).mockResolvedValue(null);

  expect((await ask({ email: "riley@example.com" })).status).toBe(401);
  expect(sendCode).not.toHaveBeenCalled();
});

it("refuses an Account that already has an email, and a retired Guest", async () => {
  findUser.mockResolvedValueOnce({ id: "u-guest", guestSince: null, retiredAt: null });
  expect((await ask({ email: "riley@example.com" })).status).toBe(403);

  findUser.mockResolvedValueOnce({ ...GUEST, retiredAt: new Date("2026-12-22") });
  expect((await ask({ email: "riley@example.com" })).status).toBe(403);

  expect(sendCode).not.toHaveBeenCalled();
});

it("asks again for an email that isn't one, or can't receive email", async () => {
  for (const email of ["", "riley", "guest-abc@guest.invalid"]) {
    expect((await ask({ email })).status).toBe(400);
  }
  expect(sendCode).not.toHaveBeenCalled();
});

it("sends nothing more to an address that's had too many codes, with the same answer", async () => {
  addressLimit.mockResolvedValue({ success: false });

  const res = await ask({ email: "riley@example.com" });

  expect(await res.json()).toEqual({ message: "Check your email." });
  expect(sendCode).not.toHaveBeenCalled();
});
