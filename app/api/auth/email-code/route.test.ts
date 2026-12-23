/**
 * Asking for a sign-in code (#54). The answer never tells whether an email has
 * an Account, and one address can't be flooded with codes. Every email is made up.
 */

import { NextRequest, after } from "next/server";

// Looking up the Account and sending the code happen after the answer.
jest.mock("next/server", () => ({ ...jest.requireActual("next/server"), after: jest.fn() }));

jest.mock("@/lib/db", () => ({
  prisma: {
    user: { findFirst: jest.fn() },
    emailCode: { create: jest.fn(), updateMany: jest.fn() },
  },
}));

jest.mock("@/lib/email", () => ({ sendSignInCodeEmail: jest.fn() }));

jest.mock("@/lib/rate-limit", () => ({
  emailCodeAddressLimiter: { limit: jest.fn() },
}));

import { prisma } from "@/lib/db";
import { sendSignInCodeEmail } from "@/lib/email";
import { emailCodeAddressLimiter } from "@/lib/rate-limit";
import { POST } from "./route";

const findUser = prisma.user.findFirst as jest.Mock;
const sendCode = sendSignInCodeEmail as jest.Mock;
const addressLimit = emailCodeAddressLimiter.limit as jest.Mock;

let afterTasks: (() => unknown)[];

async function ask(body: unknown) {
  const res = await POST(
    new NextRequest("http://localhost/api/auth/email-code", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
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
  (prisma.emailCode.create as jest.Mock).mockResolvedValue({});
  (prisma.emailCode.updateMany as jest.Mock).mockResolvedValue({ count: 0 });
  addressLimit.mockResolvedValue({ success: true });
  sendCode.mockResolvedValue(undefined);
});

it("emails a 6-digit code to an email that has an Account", async () => {
  findUser.mockResolvedValue({ id: "user-1", email: "riley@example.com" });

  const res = await ask({ email: "riley@example.com" });

  expect(res.status).toBe(200);
  expect(sendCode).toHaveBeenCalledWith("riley@example.com", expect.stringMatching(/^\d{6}$/));
});

it("gives the same answer for an email with no Account, and sends nothing", async () => {
  findUser.mockResolvedValue({ id: "user-1", email: "riley@example.com" });
  const known = await (await ask({ email: "riley@example.com" })).json();

  findUser.mockResolvedValue(null);
  sendCode.mockClear();
  const res = await ask({ email: "nobody@example.com" });

  expect(res.status).toBe(200);
  expect(await res.json()).toEqual(known);
  expect(sendCode).not.toHaveBeenCalled();
});

it("answers before looking up the Account, so the time taken gives nothing away", async () => {
  findUser.mockResolvedValue({ id: "user-1", email: "riley@example.com" });
  const res = await POST(
    new NextRequest("http://localhost/api/auth/email-code", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "riley@example.com" }),
    }),
  );

  expect(res.status).toBe(200);
  expect(findUser).not.toHaveBeenCalled();
  expect(sendCode).not.toHaveBeenCalled();
  expect(after).toHaveBeenCalledTimes(1);
});

it("stops sending to an address over its limit, with the same answer", async () => {
  findUser.mockResolvedValue({ id: "user-1", email: "riley@example.com" });
  const known = await (await ask({ email: "riley@example.com" })).json();

  addressLimit.mockResolvedValue({ success: false });
  sendCode.mockClear();
  const res = await ask({ email: "riley@example.com" });

  expect(res.status).toBe(200);
  expect(await res.json()).toEqual(known);
  expect(sendCode).not.toHaveBeenCalled();
});

it("limits per address whatever the case or spacing", async () => {
  findUser.mockResolvedValue(null);
  await ask({ email: " Riley@Example.com " });
  await ask({ email: "riley@example.com" });

  const [first, second] = addressLimit.mock.calls.map((c) => c[0]);
  expect(first).toBe(second);
  expect(first).not.toContain("riley"); // the address itself isn't kept in the limiter
});

it.each([{}, { email: "not an email" }, "not json"])("refuses a request without a valid email: %p", async (body) => {
  const res = await ask(body);
  expect(res.status).toBe(400);
  expect(sendCode).not.toHaveBeenCalled();
});
