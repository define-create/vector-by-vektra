/**
 * "Start your club, coming soon" (#76): an email left on the signed-out screen
 * is kept once, and no Account is made. The proxy limits it per IP (see
 * proxy.test.ts). The database is mocked. Every email is made up.
 */

jest.mock("@/lib/db", () => ({ prisma: {} }));

import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { POST } from "./route";

let entries: { email: string; createdAt: Date }[];
const userCreate = jest.fn();

beforeEach(() => {
  entries = [];
  userCreate.mockReset();
  Object.assign(prisma, {
    waitlistEntry: {
      upsert: jest.fn(async ({ where, create }: { where: { email: string }; create: { email: string } }) => {
        const found = entries.find((e) => e.email === where.email);
        if (found) return found;
        const made = { email: create.email, createdAt: new Date() };
        entries.push(made);
        return made;
      }),
    },
    user: { create: userCreate },
  });
});

const leave = (body: unknown) =>
  POST(new NextRequest("http://localhost/api/waitlist", { method: "POST", body: JSON.stringify(body) }));

it("keeps the email, lower-cased, and thanks them", async () => {
  const res = await leave({ email: "  Organiser@Example.com " });
  expect(res.status).toBe(200);
  expect((await res.json()).message).toMatch(/thanks/i);
  expect(entries.map((e) => e.email)).toEqual(["organiser@example.com"]);
});

it("keeps an email left twice only once, and thanks them both times", async () => {
  await leave({ email: "organiser@example.com" });
  const res = await leave({ email: "ORGANISER@example.com" });
  expect(res.status).toBe(200);
  expect(entries).toHaveLength(1);
});

it.each([{ email: "not-an-email" }, { email: "" }, {}, { email: 42 }])("refuses %j", async (body) => {
  const res = await leave(body);
  expect(res.status).toBe(400);
  expect((await res.json()).error).toBe("Enter a valid email.");
  expect(entries).toHaveLength(0);
});

it("refuses a body that isn't JSON", async () => {
  const res = await POST(new NextRequest("http://localhost/api/waitlist", { method: "POST", body: "email=x" }));
  expect(res.status).toBe(400);
});

it("never makes an Account", async () => {
  await leave({ email: "organiser@example.com" });
  expect(userCreate).not.toHaveBeenCalled();
});
